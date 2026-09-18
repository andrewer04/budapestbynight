import type { Json, Tables, TablesInsert, TablesUpdate } from "../lib/database.types";
import type { ArchiveFilter, NoteLink, NoteRecord, PageOptions, PageResult, VersionStamp } from "../lib/models";
import { StaleWriteError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { normalizeTags, requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState } from "./demoStore";
import {
  filterArchive,
  mapContentMetadata,
  matchesVersion,
  nextVersion,
  paginate,
  toPageResult,
  requireAggregateRow,
  requireUpdatedRow,
  uniqueIds,
  unwrap,
} from "./serviceUtils";

export interface NoteListOptions extends PageOptions, ArchiveFilter {
  ownerId?: string;
  query?: string;
  pinned?: boolean;
}

export interface NoteInput {
  chronicleId: string;
  ownerId: string;
  title: string;
  body?: string;
  tags?: readonly string[];
  pinned?: boolean;
  links?: readonly NoteLink[];
}

export interface NotePatch {
  title?: string;
  body?: string;
  tags?: readonly string[];
  pinned?: boolean;
  links?: readonly NoteLink[];
}

export const noteService = {
  async list(chronicleId: string, options: NoteListOptions = {}): Promise<NoteRecord[]> {
    if (isDemoMode) {
      let records = filterArchive(getDemoState().notes.filter((note) => note.chronicleId === chronicleId), options.archived);
      if (options.pinned !== undefined) records = records.filter((note) => note.pinned === options.pinned);
      if (options.ownerId) records = records.filter((note) => note.ownerId === options.ownerId);
      if (options.query?.trim()) {
        const terms = options.query.trim().toLocaleLowerCase().split(/\s+/);
        records = records.filter((note) => terms.every((term) => [note.title, note.body, ...note.tags].join(" ").toLocaleLowerCase().includes(term)));
      }
      records = [...records].sort((left, right) => Number(right.pinned) - Number(left.pinned) || right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id));
      return paginate(records, options.limit, options.offset);
    }

    const client = requireSupabase();
    let query = client.from("private_notes").select("*").eq("chronicle_id", chronicleId);
    if (options.archived !== "include") query = options.archived === "only" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
    if (options.pinned !== undefined) query = query.eq("pinned", options.pinned);
    if (options.ownerId) query = query.eq("owner_id", options.ownerId);
    if (options.query?.trim()) query = query.textSearch("private_search_vector", options.query.trim(), { config: "simple", type: "websearch" });
    query = query.order("pinned", { ascending: false }).order("updated_at", { ascending: false }).order("id", { ascending: true });
    if (options.limit !== undefined || options.offset !== undefined) {
      const offset = options.offset ?? 0;
      query = query.range(offset, offset + Math.min(options.limit ?? 100, 200) - 1);
    }
    if (options.signal) query = query.abortSignal(options.signal);
    const rows = unwrap(await query, "Could not load private notes.");
    return attachNoteLinks(rows, chronicleId);
  },

  async listPage(chronicleId: string, options: NoteListOptions = {}): Promise<PageResult<NoteRecord>> {
    const pageSize = Math.min(Math.max(1, options.limit ?? 25), 100);
    return toPageResult(await noteService.list(chronicleId, { ...options, limit: pageSize + 1 }), pageSize);
  },

  async get(chronicleId: string, noteId: string, signal?: AbortSignal): Promise<NoteRecord | null> {
    if (isDemoMode) return getDemoState().notes.find((note) => note.chronicleId === chronicleId && note.id === noteId) ?? null;
    let query = requireSupabase().from("private_notes").select("*").eq("chronicle_id", chronicleId).eq("id", noteId);
    if (signal) query = query.abortSignal(signal);
    const row = unwrap(await query.maybeSingle(), "Could not load private note.");
    return row ? (await attachNoteLinks([row], chronicleId))[0] ?? null : null;
  },

  async create(input: NoteInput): Promise<NoteRecord> {
    const values = normalizeInput(input);
    const links = normalizeLinks(input.links ?? []);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: NoteRecord = {
        id: newDemoId("note"),
        chronicleId: input.chronicleId,
        createdBy: input.ownerId,
        ownerId: input.ownerId,
        visibility: "private",
        revealAt: null,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        archivedAt: null,
        title: values.title ?? "Untitled note",
        body: values.body_markdown ?? "",
        tags: values.tags ?? [],
        pinned: values.pinned ?? false,
        links,
      };
      updateDemoState("notes", (state) => ({ ...state, notes: [record, ...state.notes] }));
      return record;
    }
    const row = requireAggregateRow<Tables<"private_notes">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "private_note",
        p_row: values as unknown as Json,
        p_links: aggregateNoteLinks(links),
        p_expected_revision: null,
        p_expected_updated_at: null,
      }),
      "note",
      undefined,
      "Could not create the private note.",
    );
    return mapNote(row, links);
  },

  async update(noteId: string, patch: NotePatch, expected: VersionStamp): Promise<NoteRecord> {
    if (isDemoMode) return updateDemoNote(noteId, patch, expected);
    const row = requireAggregateRow<Tables<"private_notes">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "private_note",
        p_row: { id: noteId, ...normalizePatch(patch) } as unknown as Json,
        p_links: patch.links === undefined ? {} : aggregateNoteLinks(normalizeLinks(patch.links)),
        p_expected_revision: expected.revision,
        p_expected_updated_at: expected.updatedAt,
      }),
      "note",
      noteId,
      "Could not update the private note.",
    );
    const [record] = await attachNoteLinks([row], row.chronicle_id);
    return record as NoteRecord;
  },

  async setPinned(noteId: string, pinned: boolean, expected: VersionStamp): Promise<NoteRecord> {
    return this.update(noteId, { pinned }, expected);
  },

  async archive(noteId: string, expected: VersionStamp): Promise<NoteRecord> {
    return setArchived(noteId, expected, new Date().toISOString());
  },

  async restore(noteId: string, expected: VersionStamp): Promise<NoteRecord> {
    return setArchived(noteId, expected, null);
  },
};

function normalizeInput(input: NoteInput): TablesInsert<"private_notes"> {
  return {
    chronicle_id: input.chronicleId,
    owner_id: input.ownerId,
    created_by: input.ownerId,
    visibility: "private",
    title: requireText(input.title, "Title", 200),
    body_markdown: input.body?.trim() ?? "",
    tags: normalizeTags(input.tags ?? []),
    pinned: input.pinned ?? false,
  };
}

function normalizePatch(patch: NotePatch): TablesUpdate<"private_notes"> {
  const values: TablesUpdate<"private_notes"> = {};
  if (patch.title !== undefined) values.title = requireText(patch.title, "Title", 200);
  if (patch.body !== undefined) values.body_markdown = patch.body.trim();
  if (patch.tags !== undefined) values.tags = normalizeTags(patch.tags);
  if (patch.pinned !== undefined) values.pinned = patch.pinned;
  return values;
}

function mapNote(row: Tables<"private_notes">, links: readonly NoteLink[]): NoteRecord {
  return {
    ...mapContentMetadata(row),
    title: row.title,
    body: row.body_markdown,
    tags: row.tags,
    pinned: row.pinned,
    links: [...links],
  };
}

async function attachNoteLinks(rows: Tables<"private_notes">[], chronicleId: string): Promise<NoteRecord[]> {
  if (rows.length === 0) return [];
  const client = requireSupabase();
  const ids = rows.map((row) => row.id);
  const [sessionsResult, questsResult, npcsResult, locationsResult] = await Promise.all([
    client.from("note_sessions").select("note_id,session_id").eq("chronicle_id", chronicleId).in("note_id", ids),
    client.from("note_quests").select("note_id,quest_id").eq("chronicle_id", chronicleId).in("note_id", ids),
    client.from("note_npcs").select("note_id,npc_id").eq("chronicle_id", chronicleId).in("note_id", ids),
    client.from("note_locations").select("note_id,location_id").eq("chronicle_id", chronicleId).in("note_id", ids),
  ]);
  const sessions = unwrap(sessionsResult, "Could not load note session links.");
  const quests = unwrap(questsResult, "Could not load note quest links.");
  const npcs = unwrap(npcsResult, "Could not load note NPC links.");
  const locations = unwrap(locationsResult, "Could not load note location links.");
  return rows.map((row) => mapNote(row, [
    ...sessions.filter((link) => link.note_id === row.id).map((link) => ({ type: "session" as const, id: link.session_id })),
    ...quests.filter((link) => link.note_id === row.id).map((link) => ({ type: "quest" as const, id: link.quest_id })),
    ...npcs.filter((link) => link.note_id === row.id).map((link) => ({ type: "npc" as const, id: link.npc_id })),
    ...locations.filter((link) => link.note_id === row.id).map((link) => ({ type: "location" as const, id: link.location_id })),
  ]));
}

function normalizeLinks(links: readonly NoteLink[]): NoteLink[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    const key = `${link.type}:${link.id}`;
    if (!link.id || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function aggregateNoteLinks(links: readonly NoteLink[]) {
  return {
    session_ids: uniqueIds(links.filter((link) => link.type === "session").map((link) => link.id)),
    quest_ids: uniqueIds(links.filter((link) => link.type === "quest").map((link) => link.id)),
    npc_ids: uniqueIds(links.filter((link) => link.type === "npc").map((link) => link.id)),
    location_ids: uniqueIds(links.filter((link) => link.type === "location").map((link) => link.id)),
  };
}

function updateDemoNote(noteId: string, patch: NotePatch, expected: VersionStamp): NoteRecord {
  const record = getDemoState().notes.find((note) => note.id === noteId);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("note", noteId);
  const values = normalizePatch(patch);
  const next = nextVersion({
    ...record,
    title: values.title ?? record.title,
    body: values.body_markdown ?? record.body,
    tags: values.tags ?? record.tags,
    pinned: values.pinned ?? record.pinned,
    links: patch.links === undefined ? record.links : normalizeLinks(patch.links),
  });
  updateDemoState("notes", (state) => ({ ...state, notes: state.notes.map((note) => note.id === noteId ? next : note) }));
  return next;
}

async function setArchived(noteId: string, expected: VersionStamp, archivedAt: string | null): Promise<NoteRecord> {
  if (isDemoMode) {
    const record = updateDemoNote(noteId, {}, expected);
    const next = { ...record, archivedAt };
    updateDemoState("notes", (state) => ({ ...state, notes: state.notes.map((note) => note.id === noteId ? next : note) }));
    return next;
  }
  const client = requireSupabase();
  let query = client.from("private_notes").update({ archived_at: archivedAt }).eq("id", noteId).eq("revision", expected.revision);
  if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
  const row = requireUpdatedRow(await query.select("*").maybeSingle(), "note", noteId);
  return (await attachNoteLinks([row], row.chronicle_id))[0] as NoteRecord;
}
