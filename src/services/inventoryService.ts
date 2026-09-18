import type { ContentVisibility, Tables, TablesInsert, TablesUpdate } from "../lib/database.types";
import type { ArchiveFilter, InventoryRecord, PageOptions, PageResult, VersionStamp } from "../lib/models";
import { StaleWriteError, validationError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState } from "./demoStore";
import {
  textContainsFilter,
  filterArchive,
  mapContentMetadata,
  matchesVersion,
  nextVersion,
  paginate,
  toPageResult,
  requireUpdatedRow,
  unwrap,
} from "./serviceUtils";

export interface InventoryListOptions extends PageOptions, ArchiveFilter {
  ownerId?: string;
  query?: string;
  searchFields?: "private" | "shared";
  scope?: "all" | "shared" | "private";
}

export interface InventoryInput {
  chronicleId: string;
  createdBy: string;
  name: string;
  description?: string;
  quantity?: number;
  category?: string;
  holder?: string;
  acquisition?: string;
  notes?: string;
  relatedSessionId?: string | null;
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

export type InventoryPatch = Partial<Omit<InventoryInput, "chronicleId" | "createdBy">>;

export const inventoryService = {
  async list(chronicleId: string, options: InventoryListOptions = {}): Promise<InventoryRecord[]> {
    if (isDemoMode) {
      let records = filterArchive(getDemoState().inventory.filter((item) => item.chronicleId === chronicleId), options.archived);
      if (options.scope === "shared") records = records.filter((item) => item.visibility === "shared");
      if (options.scope === "private") records = records.filter((item) => item.visibility === "private");
      if (options.ownerId) records = records.filter((item) => item.ownerId === options.ownerId);
      if (options.query?.trim()) {
        const terms = options.query.trim().toLocaleLowerCase().split(/\s+/);
        records = options.searchFields === "shared"
          ? records.filter((item) => [item.name, item.description, item.holder].some((value) => value.toLocaleLowerCase().includes(options.query!.trim().toLocaleLowerCase())))
          : records.filter((item) => terms.every((term) => [item.name, item.description, item.category, item.notes].join(" ").toLocaleLowerCase().includes(term)));
      }
      records = [...records].sort((left, right) => right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id));
      return paginate(records, options.limit, options.offset);
    }

    const client = requireSupabase();
    let query = client.from("inventory_items").select("*").eq("chronicle_id", chronicleId);
    if (options.archived !== "include") query = options.archived === "only" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
    if (options.scope === "shared") query = query.eq("visibility", "shared");
    if (options.scope === "private") query = query.eq("visibility", "private");
    if (options.ownerId) query = query.eq("owner_id", options.ownerId);
    if (options.query?.trim() && options.searchFields === "shared") query = query.or(textContainsFilter(["name", "description_markdown", "holder"], options.query));
    else if (options.query?.trim()) query = query.textSearch("private_search_vector", options.query.trim(), { config: "simple", type: "websearch" });
    query = query.order("created_at", { ascending: false }).order("id", { ascending: true });
    if (options.limit !== undefined || options.offset !== undefined) {
      const offset = options.offset ?? 0;
      query = query.range(offset, offset + Math.min(options.limit ?? 100, 200) - 1);
    }
    if (options.signal) query = query.abortSignal(options.signal);
    return unwrap(await query, "Could not load inventory.").map(mapInventory);
  },

  async listPage(chronicleId: string, options: InventoryListOptions = {}): Promise<PageResult<InventoryRecord>> {
    const pageSize = Math.min(Math.max(1, options.limit ?? 25), 100);
    return toPageResult(await inventoryService.list(chronicleId, { ...options, limit: pageSize + 1 }), pageSize);
  },

  async get(chronicleId: string, id: string, signal?: AbortSignal): Promise<InventoryRecord | null> {
    if (isDemoMode) return getDemoState().inventory.find((record) => record.chronicleId === chronicleId && record.id === id) ?? null;
    let request = requireSupabase().from("inventory_items").select("*").eq("chronicle_id", chronicleId).eq("id", id);
    if (signal) request = request.abortSignal(signal);
    const row = unwrap(await request.maybeSingle(), "Could not load the inventory item.");
    return row ? mapInventory(row) : null;
  },

  async create(input: InventoryInput): Promise<InventoryRecord> {
    const values = normalizeInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: InventoryRecord = {
        id: newDemoId("inventory"),
        chronicleId: input.chronicleId,
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        archivedAt: null,
        visibility: values.visibility ?? "shared",
        ownerId: values.owner_id ?? null,
        revealAt: values.reveal_at ?? null,
        name: values.name,
        description: values.description_markdown ?? "",
        quantity: values.quantity ?? 1,
        category: values.category ?? "",
        holder: values.holder ?? "",
        acquisition: values.acquisition_source ?? "",
        notes: values.notes_markdown ?? "",
        relatedSessionId: values.related_session_id ?? null,
      };
      updateDemoState("inventory", (state) => ({ ...state, inventory: [record, ...state.inventory] }));
      return record;
    }
    const row = unwrap(await requireSupabase().from("inventory_items").insert(values).select("*").single(), "Could not create the inventory item.");
    return mapInventory(row);
  },

  async update(itemId: string, patch: InventoryPatch, expected: VersionStamp): Promise<InventoryRecord> {
    if (isDemoMode) return updateDemoItem(itemId, patch, expected);
    const client = requireSupabase();
    let query = client.from("inventory_items").update(normalizePatch(patch)).eq("id", itemId).eq("revision", expected.revision);
    if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
    return mapInventory(requireUpdatedRow(await query.select("*").maybeSingle(), "inventory item", itemId));
  },

  async archive(itemId: string, expected: VersionStamp): Promise<InventoryRecord> {
    return setArchived(itemId, expected, new Date().toISOString());
  },

  async restore(itemId: string, expected: VersionStamp): Promise<InventoryRecord> {
    return setArchived(itemId, expected, null);
  },
};

function normalizeInput(input: InventoryInput): TablesInsert<"inventory_items"> {
  validateQuantity(input.quantity ?? 1);
  const visibility = input.visibility ?? "shared";
  if (visibility === "private" && !input.ownerId) throw validationError("Private inventory needs an owner.");
  return {
    chronicle_id: input.chronicleId,
    created_by: input.createdBy,
    name: requireText(input.name, "Name", 200),
    description_markdown: input.description?.trim() ?? "",
    quantity: input.quantity ?? 1,
    category: input.category?.trim() ?? "",
    holder: input.holder?.trim() ?? "",
    acquisition_source: input.acquisition?.trim() || null,
    notes_markdown: input.notes?.trim() ?? "",
    related_session_id: input.relatedSessionId ?? null,
    visibility,
    owner_id: visibility === "private" ? input.ownerId : input.ownerId ?? null,
    reveal_at: input.revealAt ?? null,
  };
}

function normalizePatch(patch: InventoryPatch): TablesUpdate<"inventory_items"> {
  const values: TablesUpdate<"inventory_items"> = {};
  if (patch.name !== undefined) values.name = requireText(patch.name, "Name", 200);
  if (patch.description !== undefined) values.description_markdown = patch.description.trim();
  if (patch.quantity !== undefined) { validateQuantity(patch.quantity); values.quantity = patch.quantity; }
  if (patch.category !== undefined) values.category = patch.category.trim();
  if (patch.holder !== undefined) values.holder = patch.holder.trim();
  if (patch.acquisition !== undefined) values.acquisition_source = patch.acquisition.trim() || null;
  if (patch.notes !== undefined) values.notes_markdown = patch.notes.trim();
  if (patch.relatedSessionId !== undefined) values.related_session_id = patch.relatedSessionId;
  if (patch.visibility !== undefined) values.visibility = patch.visibility;
  if (patch.ownerId !== undefined) values.owner_id = patch.ownerId;
  if (patch.revealAt !== undefined) values.reveal_at = patch.revealAt;
  return values;
}

function mapInventory(row: Tables<"inventory_items">): InventoryRecord {
  return {
    ...mapContentMetadata(row),
    name: row.name,
    description: row.description_markdown,
    quantity: row.quantity,
    category: row.category ?? "",
    holder: row.holder ?? "",
    acquisition: row.acquisition_source ?? "",
    notes: row.notes_markdown,
    relatedSessionId: row.related_session_id,
  };
}

function updateDemoItem(itemId: string, patch: InventoryPatch, expected: VersionStamp): InventoryRecord {
  const record = getDemoState().inventory.find((item) => item.id === itemId);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("inventory item", itemId);
  const values = normalizePatch(patch);
  const next = nextVersion({
    ...record,
    name: values.name ?? record.name,
    description: values.description_markdown ?? record.description,
    quantity: values.quantity ?? record.quantity,
    category: values.category ?? record.category,
    holder: values.holder ?? record.holder,
    acquisition: values.acquisition_source ?? record.acquisition,
    notes: values.notes_markdown ?? record.notes,
    relatedSessionId: values.related_session_id === undefined ? record.relatedSessionId : values.related_session_id,
    visibility: values.visibility ?? record.visibility,
    ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id,
    revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at,
  });
  if (next.visibility === "private" && !next.ownerId) throw validationError("Private inventory needs an owner.");
  updateDemoState("inventory", (state) => ({ ...state, inventory: state.inventory.map((item) => item.id === itemId ? next : item) }));
  return next;
}

async function setArchived(itemId: string, expected: VersionStamp, archivedAt: string | null): Promise<InventoryRecord> {
  if (isDemoMode) {
    const record = updateDemoItem(itemId, {}, expected);
    const next = { ...record, archivedAt };
    updateDemoState("inventory", (state) => ({ ...state, inventory: state.inventory.map((item) => item.id === itemId ? next : item) }));
    return next;
  }
  const client = requireSupabase();
  let query = client.from("inventory_items").update({ archived_at: archivedAt }).eq("id", itemId).eq("revision", expected.revision);
  if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
  return mapInventory(requireUpdatedRow(await query.select("*").maybeSingle(), "inventory item", itemId));
}

function validateQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1_000_000) {
    throw validationError("Quantity must be a whole number between 0 and 1,000,000.");
  }
}
