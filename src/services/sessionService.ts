import type { ContentVisibility, Json, Tables, TablesInsert, TablesUpdate } from "../lib/database.types";
import type { ArchiveFilter, PageOptions, PageResult, SessionRecord, VersionStamp } from "../lib/models";
import { StaleWriteError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState, type DemoState } from "./demoStore";
import {
  filterArchive,
  mapContentMetadata,
  matchesVersion,
  nextVersion,
  paginate,
  toPageResult,
  readStringArray,
  requireAggregateRow,
  requireUpdatedRow,
  uniqueIds,
  unwrap,
} from "./serviceUtils";

export interface SessionListOptions extends PageOptions, ArchiveFilter {}

export interface SessionInput {
  chronicleId: string;
  createdBy: string;
  number: number;
  title: string;
  date: string;
  summary?: string;
  plot?: string;
  majorEvents?: readonly string[];
  questIds?: readonly string[];
  npcIds?: readonly string[];
  locationIds?: readonly string[];
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

export interface SessionPatch {
  number?: number;
  title?: string;
  date?: string;
  summary?: string;
  plot?: string;
  majorEvents?: readonly string[];
  questIds?: readonly string[];
  npcIds?: readonly string[];
  locationIds?: readonly string[];
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

export const sessionService = {
  async list(chronicleId: string, options: SessionListOptions = {}): Promise<SessionRecord[]> {
    if (isDemoMode) {
      const records = [...filterArchive(getDemoState().sessions.filter((session) => session.chronicleId === chronicleId), options.archived)]
        .sort((left, right) => right.number - left.number || left.id.localeCompare(right.id));
      return paginate(records, options.limit, options.offset);
    }

    const client = requireSupabase();
    let query = client.from("sessions").select("*").eq("chronicle_id", chronicleId);
    if (options.archived !== "include") {
      query = options.archived === "only" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
    }
    query = query.order("session_number", { ascending: false }).order("id", { ascending: true });
    if (options.limit !== undefined || options.offset !== undefined) {
      const offset = options.offset ?? 0;
      query = query.range(offset, offset + Math.min(options.limit ?? 100, 200) - 1);
    }

    if (options.signal) query = query.abortSignal(options.signal);
    const rows = unwrap(await query, "Could not load sessions.");
    return attachSessionLinks(rows, chronicleId);
  },

  async listPage(chronicleId: string, options: SessionListOptions = {}): Promise<PageResult<SessionRecord>> {
    const pageSize = Math.min(Math.max(1, options.limit ?? 25), 100);
    return toPageResult(await sessionService.list(chronicleId, { ...options, limit: pageSize + 1 }), pageSize);
  },

  async getMany(chronicleId: string, sessionIds: readonly string[], signal?: AbortSignal): Promise<SessionRecord[]> {
    const ids = [...new Set(sessionIds)].filter(Boolean);
    if (!ids.length) return [];
    if (isDemoMode) return getDemoState().sessions.filter((session) => session.chronicleId === chronicleId && ids.includes(session.id));
    let query = requireSupabase().from("sessions").select("*").eq("chronicle_id", chronicleId).in("id", ids).order("session_number", { ascending: false }).order("id");
    if (signal) query = query.abortSignal(signal);
    return attachSessionLinks(unwrap(await query, "Could not load related sessions."), chronicleId);
  },

  async get(sessionId: string, signal?: AbortSignal): Promise<SessionRecord> {
    if (isDemoMode) {
      const record = getDemoState().sessions.find((session) => session.id === sessionId);
      if (!record) throw new Error("Session not found.");
      return record;
    }
    let query = requireSupabase().from("sessions").select("*").eq("id", sessionId);
    if (signal) query = query.abortSignal(signal);
    const row = unwrap(
      await query.single(),
      "Could not load the session.",
    );
    return (await attachSessionLinks([row], row.chronicle_id))[0] as SessionRecord;
  },

  async create(input: SessionInput): Promise<SessionRecord> {
    const values = normalizeInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: SessionRecord = {
        id: newDemoId("session"),
        chronicleId: input.chronicleId,
        createdBy: input.createdBy,
        visibility: input.visibility ?? "shared",
        ownerId: input.ownerId ?? null,
        revealAt: input.revealAt ?? null,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        archivedAt: null,
        number: values.session_number,
        title: values.title,
        date: values.session_date,
        summary: values.summary_markdown ?? "",
        plot: values.plot_markdown ?? "",
        majorEvents: readStringArray(values.major_events),
        questIds: uniqueIds(input.questIds ?? []),
        npcIds: uniqueIds(input.npcIds ?? []),
        locationIds: uniqueIds(input.locationIds ?? []),
      };
      updateDemoState("sessions", (current) => reconcileSessionRelationships({
        ...current,
        sessions: [record, ...current.sessions],
      }, record));
      notifyRelationshipReaders();
      return record;
    }

    const questIds = uniqueIds(input.questIds ?? []);
    const npcIds = uniqueIds(input.npcIds ?? []);
    const locationIds = uniqueIds(input.locationIds ?? []);
    const row = requireAggregateRow<Tables<"sessions">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "session",
        p_row: values as unknown as Json,
        p_links: { quest_ids: questIds, npc_ids: npcIds, location_ids: locationIds },
        p_expected_revision: null,
        p_expected_updated_at: null,
      }),
      "session",
      undefined,
      "Could not create the session.",
    );
    return mapSession(row, questIds, npcIds, locationIds);
  },

  async update(sessionId: string, patch: SessionPatch, expected: VersionStamp): Promise<SessionRecord> {
    if (isDemoMode) return updateDemoSession(sessionId, patch, expected);

    const links: Record<string, string[]> = {};
    if (patch.questIds !== undefined) links.quest_ids = uniqueIds(patch.questIds);
    if (patch.npcIds !== undefined) links.npc_ids = uniqueIds(patch.npcIds);
    if (patch.locationIds !== undefined) links.location_ids = uniqueIds(patch.locationIds);
    const row = requireAggregateRow<Tables<"sessions">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "session",
        p_row: { id: sessionId, ...normalizePatch(patch) } as unknown as Json,
        p_links: links,
        p_expected_revision: expected.revision,
        p_expected_updated_at: expected.updatedAt,
      }),
      "session",
      sessionId,
      "Could not update the session.",
    );
    return (await attachSessionLinks([row], row.chronicle_id))[0] as SessionRecord;
  },

  async archive(sessionId: string, expected: VersionStamp): Promise<SessionRecord> {
    return setArchived(sessionId, expected, new Date().toISOString());
  },

  async restore(sessionId: string, expected: VersionStamp): Promise<SessionRecord> {
    return setArchived(sessionId, expected, null);
  },
};

function normalizeInput(input: SessionInput): TablesInsert<"sessions"> {
  if (!Number.isInteger(input.number) || input.number < 1) throw new Error("Session number must be a positive integer.");
  return {
    chronicle_id: input.chronicleId,
    created_by: input.createdBy,
    session_number: input.number,
    title: requireText(input.title, "Title", 200),
    session_date: requireText(input.date, "Session date", 100),
    summary_markdown: input.summary?.trim() ?? "",
    plot_markdown: input.plot?.trim() ?? "",
    major_events: uniqueIds(input.majorEvents?.map((event) => event.trim()).filter(Boolean) ?? []),
    visibility: input.visibility ?? "shared",
    owner_id: input.ownerId ?? null,
    reveal_at: input.revealAt ?? null,
  };
}

function normalizePatch(patch: SessionPatch): TablesUpdate<"sessions"> {
  const values: TablesUpdate<"sessions"> = {};
  if (patch.number !== undefined) values.session_number = patch.number;
  if (patch.title !== undefined) values.title = requireText(patch.title, "Title", 200);
  if (patch.date !== undefined) values.session_date = requireText(patch.date, "Session date", 100);
  if (patch.summary !== undefined) values.summary_markdown = patch.summary.trim();
  if (patch.plot !== undefined) values.plot_markdown = patch.plot.trim();
  if (patch.majorEvents !== undefined) values.major_events = patch.majorEvents.map((event) => event.trim()).filter(Boolean);
  if (patch.visibility !== undefined) values.visibility = patch.visibility;
  if (patch.ownerId !== undefined) values.owner_id = patch.ownerId;
  if (patch.revealAt !== undefined) values.reveal_at = patch.revealAt;
  return values;
}

async function attachSessionLinks(rows: Tables<"sessions">[], chronicleId: string): Promise<SessionRecord[]> {
  if (rows.length === 0) return [];
  const client = requireSupabase();
  const ids = rows.map((row) => row.id);
  const [questResult, npcResult, locationResult] = await Promise.all([
    client.from("session_quests").select("session_id,quest_id").eq("chronicle_id", chronicleId).in("session_id", ids),
    client.from("session_npcs").select("session_id,npc_id").eq("chronicle_id", chronicleId).in("session_id", ids),
    client.from("session_locations").select("session_id,location_id").eq("chronicle_id", chronicleId).in("session_id", ids),
  ]);
  const quests = unwrap(questResult, "Could not load session quest links.");
  const npcs = unwrap(npcResult, "Could not load session NPC links.");
  const locations = unwrap(locationResult, "Could not load session location links.");
  return rows.map((row) => mapSession(
    row,
    quests.filter((link) => link.session_id === row.id).map((link) => link.quest_id),
    npcs.filter((link) => link.session_id === row.id).map((link) => link.npc_id),
    locations.filter((link) => link.session_id === row.id).map((link) => link.location_id),
  ));
}

function mapSession(
  row: Tables<"sessions">,
  questIds: readonly string[],
  npcIds: readonly string[],
  locationIds: readonly string[],
): SessionRecord {
  return {
    ...mapContentMetadata(row),
    number: row.session_number,
    title: row.title,
    date: row.session_date,
    summary: row.summary_markdown,
    plot: row.plot_markdown,
    majorEvents: readStringArray(row.major_events),
    questIds: uniqueIds(questIds),
    npcIds: uniqueIds(npcIds),
    locationIds: uniqueIds(locationIds),
  };
}

function updateDemoSession(sessionId: string, patch: SessionPatch, expected: VersionStamp): SessionRecord {
  const current = getDemoState();
  const record = current.sessions.find((session) => session.id === sessionId);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("session", sessionId);
  const values = normalizePatch(patch);
  const next = nextVersion({
    ...record,
    number: values.session_number ?? record.number,
    title: values.title ?? record.title,
    date: values.session_date ?? record.date,
    summary: values.summary_markdown ?? record.summary,
    plot: values.plot_markdown ?? record.plot,
    majorEvents: values.major_events ? readStringArray(values.major_events) : record.majorEvents,
    questIds: patch.questIds ? uniqueIds(patch.questIds) : record.questIds,
    npcIds: patch.npcIds ? uniqueIds(patch.npcIds) : record.npcIds,
    locationIds: patch.locationIds ? uniqueIds(patch.locationIds) : record.locationIds,
    visibility: values.visibility ?? record.visibility,
    ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id,
    revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at,
  });
  updateDemoState("sessions", (state) => reconcileSessionRelationships({
    ...state,
    sessions: state.sessions.map((session) => session.id === sessionId ? next : session),
  }, next));
  notifyRelationshipReaders();
  return next;
}

function reconcileSessionRelationships(state: DemoState, session: SessionRecord): DemoState {
  const questIds = new Set(session.questIds);
  const npcIds = new Set(session.npcIds);
  const locationIds = new Set(session.locationIds);
  return {
    ...state,
    quests: state.quests.map((quest) => {
      const sessionIds = setInverseId(quest.sessionIds, session.id, questIds.has(quest.id));
      return sessionIds === quest.sessionIds ? quest : { ...quest, sessionIds };
    }),
    npcs: state.npcs.map((npc) => {
      const sessionIds = setInverseId(npc.sessionIds, session.id, npcIds.has(npc.id));
      return sessionIds === npc.sessionIds ? npc : { ...npc, sessionIds };
    }),
    locations: state.locations.map((location) => {
      const sessionIds = setInverseId(location.sessionIds, session.id, locationIds.has(location.id));
      return sessionIds === location.sessionIds ? location : { ...location, sessionIds };
    }),
  };
}

function setInverseId(ids: string[], ownerId: string, include: boolean): string[] {
  const normalized = uniqueIds(ids);
  const includesOwner = normalized.includes(ownerId);
  if (include && includesOwner) return normalized.length === ids.length ? ids : normalized;
  if (include) return [...normalized, ownerId];
  if (!includesOwner) return normalized.length === ids.length ? ids : normalized;
  return normalized.filter((id) => id !== ownerId);
}

function notifyRelationshipReaders(): void {
  updateDemoState("quests", (state) => state);
  updateDemoState("world", (state) => state);
}

async function setArchived(sessionId: string, expected: VersionStamp, archivedAt: string | null): Promise<SessionRecord> {
  if (isDemoMode) {
    const record = updateDemoSession(sessionId, {}, expected);
    const next = { ...record, archivedAt };
    updateDemoState("sessions", (state) => ({
      ...state,
      sessions: state.sessions.map((session) => session.id === sessionId ? next : session),
    }));
    return next;
  }
  const client = requireSupabase();
  let query = client.from("sessions").update({ archived_at: archivedAt }).eq("id", sessionId).eq("revision", expected.revision);
  if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
  const row = requireUpdatedRow(await query.select("*").maybeSingle(), "session", sessionId);
  return (await attachSessionLinks([row], row.chronicle_id))[0] as SessionRecord;
}
