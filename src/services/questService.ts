import type { ContentVisibility, Json, Tables, TablesInsert, TablesUpdate } from "../lib/database.types";
import type { ArchiveFilter, PageOptions, PageResult, QuestRecord, VersionStamp } from "../lib/models";
import { StaleWriteError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { optionalText, requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState, type DemoState } from "./demoStore";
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

export interface QuestListOptions extends PageOptions, ArchiveFilter {
  status?: QuestRecord["status"];
  owner?: string;
  query?: string;
}

export interface QuestInput {
  chronicleId: string;
  createdBy: string;
  title: string;
  description?: string;
  priority?: QuestRecord["priority"];
  status?: QuestRecord["status"];
  owner?: string;
  location?: string;
  due?: string | null;
  outcome?: string | null;
  npcIds?: readonly string[];
  locationIds?: readonly string[];
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

export type QuestPatch = Partial<Omit<QuestInput, "chronicleId" | "createdBy">>;

export const questService = {
  async list(chronicleId: string, options: QuestListOptions = {}): Promise<QuestRecord[]> {
    if (isDemoMode) {
      let records = getDemoState().quests.filter((quest) => quest.chronicleId === chronicleId);
      records = filterArchive(records, options.archived);
      if (options.status) records = records.filter((quest) => quest.status === options.status);
      if (options.owner) records = records.filter((quest) => quest.owner === options.owner);
      if (options.query) {
        const search = options.query.toLocaleLowerCase();
        records = records.filter((quest) => `${quest.title} ${quest.description} ${quest.location}`.toLocaleLowerCase().includes(search));
      }
      records = [...records].sort((left, right) => right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id));
      return paginate(records, options.limit, options.offset);
    }

    const client = requireSupabase();
    let query = client.from("quests").select("*").eq("chronicle_id", chronicleId);
    if (options.archived !== "include") query = options.archived === "only" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
    if (options.status) query = query.eq("status", options.status);
    if (options.owner) query = query.eq("owner_label", options.owner);
    if (options.query) query = query.ilike("title", `%${options.query.replaceAll("%", "\\%").replaceAll("_", "\\_")}%`);
    query = query.order("created_at", { ascending: false }).order("id", { ascending: true });
    if (options.limit !== undefined || options.offset !== undefined) {
      const offset = options.offset ?? 0;
      query = query.range(offset, offset + Math.min(options.limit ?? 100, 200) - 1);
    }
    if (options.signal) query = query.abortSignal(options.signal);
    const rows = unwrap(await query, "Could not load quests.");
    return attachLinks(rows, chronicleId);
  },

  async listPage(chronicleId: string, options: QuestListOptions = {}): Promise<PageResult<QuestRecord>> {
    const pageSize = Math.min(Math.max(1, options.limit ?? 25), 100);
    return toPageResult(await questService.list(chronicleId, { ...options, limit: pageSize + 1 }), pageSize);
  },

  async getMany(chronicleId: string, questIds: readonly string[], signal?: AbortSignal): Promise<QuestRecord[]> {
    const ids = [...new Set(questIds)].filter(Boolean);
    if (!ids.length) return [];
    if (isDemoMode) return getDemoState().quests.filter((quest) => quest.chronicleId === chronicleId && ids.includes(quest.id));
    let query = requireSupabase().from("quests").select("*").eq("chronicle_id", chronicleId).in("id", ids).order("created_at", { ascending: false }).order("id");
    if (signal) query = query.abortSignal(signal);
    return attachLinks(unwrap(await query, "Could not load related quests."), chronicleId);
  },

  async create(input: QuestInput): Promise<QuestRecord> {
    const values = normalizeInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: QuestRecord = {
        id: newDemoId("quest"),
        chronicleId: input.chronicleId,
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        archivedAt: null,
        visibility: input.visibility ?? "shared",
        ownerId: input.ownerId ?? null,
        revealAt: input.revealAt ?? null,
        title: values.title,
        description: values.description_markdown ?? "",
        priority: values.priority ?? "normal",
        status: values.status ?? "upcoming",
        owner: values.owner_label ?? "",
        location: input.location?.trim() ?? "",
        due: values.due_at ?? null,
        outcome: values.outcome_markdown ?? null,
        npcIds: uniqueIds(input.npcIds ?? []),
        locationIds: uniqueIds(input.locationIds ?? []),
        sessionIds: [],
      };
      updateDemoState("quests", (state) => reconcileQuestRelationships({
        ...state,
        quests: [record, ...state.quests],
      }, record));
      notifyWorldRelationshipReaders();
      return record;
    }
    const npcIds = uniqueIds(input.npcIds ?? []);
    const locationIds = uniqueIds(input.locationIds ?? []);
    const row = requireAggregateRow<Tables<"quests">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "quest",
        p_row: values as unknown as Json,
        p_links: { npc_ids: npcIds, location_ids: locationIds },
        p_expected_revision: null,
        p_expected_updated_at: null,
      }),
      "quest",
      undefined,
      "Could not create the quest.",
    );
    return mapQuest(row, npcIds, locationIds, []);
  },

  async update(questId: string, patch: QuestPatch, expected: VersionStamp): Promise<QuestRecord> {
    if (isDemoMode) return updateDemoQuest(questId, patch, expected);
    const links: Record<string, string[]> = {};
    if (patch.npcIds !== undefined) links.npc_ids = uniqueIds(patch.npcIds);
    if (patch.locationIds !== undefined) links.location_ids = uniqueIds(patch.locationIds);
    const row = requireAggregateRow<Tables<"quests">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "quest",
        p_row: { id: questId, ...normalizePatch(patch) } as unknown as Json,
        p_links: links,
        p_expected_revision: expected.revision,
        p_expected_updated_at: expected.updatedAt,
      }),
      "quest",
      questId,
      "Could not update the quest.",
    );
    const [record] = await attachLinks([row], row.chronicle_id);
    return record as QuestRecord;
  },

  async archive(questId: string, expected: VersionStamp): Promise<QuestRecord> {
    return setArchived(questId, expected, new Date().toISOString());
  },

  async restore(questId: string, expected: VersionStamp): Promise<QuestRecord> {
    return setArchived(questId, expected, null);
  },
};

function normalizeInput(input: QuestInput): TablesInsert<"quests"> {
  return {
    chronicle_id: input.chronicleId,
    created_by: input.createdBy,
    title: requireText(input.title, "Title", 200),
    description_markdown: input.description?.trim() ?? "",
    priority: input.priority ?? "normal",
    status: input.status ?? "upcoming",
    owner_label: input.owner?.trim() ?? "",
    due_at: optionalText(input.due, 200),
    completed_at: input.status === "completed" ? new Date().toISOString() : null,
    outcome_markdown: optionalText(input.outcome),
    visibility: input.visibility ?? "shared",
    owner_id: input.ownerId ?? null,
    reveal_at: input.revealAt ?? null,
  };
}

function normalizePatch(patch: QuestPatch): TablesUpdate<"quests"> {
  const values: TablesUpdate<"quests"> = {};
  if (patch.title !== undefined) values.title = requireText(patch.title, "Title", 200);
  if (patch.description !== undefined) values.description_markdown = patch.description.trim();
  if (patch.priority !== undefined) values.priority = patch.priority;
  if (patch.status !== undefined) {
    values.status = patch.status;
    values.completed_at = patch.status === "completed" ? new Date().toISOString() : null;
  }
  if (patch.owner !== undefined) values.owner_label = patch.owner.trim();
  if (patch.due !== undefined) values.due_at = optionalText(patch.due, 200);
  if (patch.outcome !== undefined) values.outcome_markdown = optionalText(patch.outcome);
  if (patch.visibility !== undefined) values.visibility = patch.visibility;
  if (patch.ownerId !== undefined) values.owner_id = patch.ownerId;
  if (patch.revealAt !== undefined) values.reveal_at = patch.revealAt;
  return values;
}

async function attachLinks(rows: Tables<"quests">[], chronicleId: string): Promise<QuestRecord[]> {
  if (rows.length === 0) return [];
  const client = requireSupabase();
  const ids = rows.map((row) => row.id);
  const [npcResult, locationResult, sessionResult] = await Promise.all([
    client.from("quest_npcs").select("quest_id,npc_id").eq("chronicle_id", chronicleId).in("quest_id", ids),
    client.from("quest_locations").select("quest_id,location_id").eq("chronicle_id", chronicleId).in("quest_id", ids),
    client.from("session_quests").select("session_id,quest_id").eq("chronicle_id", chronicleId).in("quest_id", ids),
  ]);
  const npcs = unwrap(npcResult, "Could not load quest NPC links.");
  const locations = unwrap(locationResult, "Could not load quest location links.");
  const sessions = unwrap(sessionResult, "Could not load quest session links.");
  return rows.map((row) => mapQuest(
    row,
    npcs.filter((link) => link.quest_id === row.id).map((link) => link.npc_id),
    locations.filter((link) => link.quest_id === row.id).map((link) => link.location_id),
    sessions.filter((link) => link.quest_id === row.id).map((link) => link.session_id),
  ));
}

function mapQuest(row: Tables<"quests">, npcIds: readonly string[], locationIds: readonly string[], sessionIds: readonly string[]): QuestRecord {
  return {
    ...mapContentMetadata(row),
    title: row.title,
    description: row.description_markdown,
    priority: row.priority,
    status: row.status,
    owner: row.owner_label,
    location: "",
    due: row.due_at,
    outcome: row.outcome_markdown,
    npcIds: uniqueIds(npcIds),
    locationIds: uniqueIds(locationIds),
    sessionIds: uniqueIds(sessionIds),
  };
}

function updateDemoQuest(questId: string, patch: QuestPatch, expected: VersionStamp): QuestRecord {
  const record = getDemoState().quests.find((quest) => quest.id === questId);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("quest", questId);
  const values = normalizePatch(patch);
  const next = nextVersion({
    ...record,
    title: values.title ?? record.title,
    description: values.description_markdown ?? record.description,
    priority: values.priority ?? record.priority,
    status: values.status ?? record.status,
    owner: values.owner_label ?? record.owner,
    location: patch.location === undefined ? record.location : patch.location.trim(),
    due: values.due_at === undefined ? record.due : values.due_at,
    outcome: values.outcome_markdown === undefined ? record.outcome : values.outcome_markdown,
    npcIds: patch.npcIds ? uniqueIds(patch.npcIds) : record.npcIds,
    locationIds: patch.locationIds ? uniqueIds(patch.locationIds) : record.locationIds,
    visibility: values.visibility ?? record.visibility,
    ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id,
    revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at,
  });
  updateDemoState("quests", (state) => reconcileQuestRelationships({
    ...state,
    quests: state.quests.map((quest) => quest.id === questId ? next : quest),
  }, next));
  notifyWorldRelationshipReaders();
  return next;
}

function reconcileQuestRelationships(state: DemoState, quest: QuestRecord): DemoState {
  const npcIds = new Set(quest.npcIds);
  const locationIds = new Set(quest.locationIds);
  return {
    ...state,
    npcs: state.npcs.map((npc) => {
      const questIds = setInverseId(npc.questIds, quest.id, npcIds.has(npc.id));
      return questIds === npc.questIds ? npc : { ...npc, questIds };
    }),
    locations: state.locations.map((location) => {
      const questIds = setInverseId(location.questIds, quest.id, locationIds.has(location.id));
      return questIds === location.questIds ? location : { ...location, questIds };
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

function notifyWorldRelationshipReaders(): void {
  updateDemoState("world", (state) => state);
}

async function setArchived(questId: string, expected: VersionStamp, archivedAt: string | null): Promise<QuestRecord> {
  if (isDemoMode) {
    const record = updateDemoQuest(questId, {}, expected);
    const next = { ...record, archivedAt };
    updateDemoState("quests", (state) => ({ ...state, quests: state.quests.map((quest) => quest.id === questId ? next : quest) }));
    return next;
  }
  const client = requireSupabase();
  let query = client.from("quests").update({ archived_at: archivedAt }).eq("id", questId).eq("revision", expected.revision);
  if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
  const row = requireUpdatedRow(await query.select("*").maybeSingle(), "quest", questId);
  return (await attachLinks([row], row.chronicle_id))[0] as QuestRecord;
}
