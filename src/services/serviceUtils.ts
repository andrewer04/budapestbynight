import type { ContentMetadata, PageResult } from "../lib/models";
import type { Json, Tables } from "../lib/database.types";
import { StaleWriteError, toDataError } from "../lib/errors";

type ContentRow =
  | Tables<"sessions">
  | Tables<"quests">
  | Tables<"characters">
  | Tables<"npcs">
  | Tables<"locations">
  | Tables<"inventory_items">
  | Tables<"boons">
  | Tables<"wishlist_entries">
  | Tables<"private_notes">
  | Tables<"homebrew_rules">
  | Tables<"attachments">;

export function unwrap<T>(result: { data: T; error: unknown }, fallbackMessage: string): NonNullable<T> {
  if (result.error) throw toDataError(result.error, fallbackMessage);
  if (result.data === null) throw toDataError(new Error(fallbackMessage), fallbackMessage);
  return result.data as NonNullable<T>;
}

export function requireUpdatedRow<T>(
  result: { data: T; error: unknown },
  entity: string,
  entityId: string,
): NonNullable<T> {
  if (result.error) throw toDataError(result.error, `Could not update ${entity}.`);
  const row = result.data;
  if (!row) throw new StaleWriteError(entity, entityId);
  return row as NonNullable<T>;
}

/** Maps the atomic aggregate RPC boundary without leaking Postgres details to the UI. */
export function requireAggregateRow<T>(
  result: { data: Json | null; error: unknown },
  entity: string,
  entityId: string | undefined,
  fallbackMessage: string,
): T {
  if (result.error) {
    const code = typeof result.error === "object" && result.error !== null && "code" in result.error
      ? String(result.error.code)
      : undefined;
    if (entityId && (code === "40001" || code === "P0002")) {
      throw new StaleWriteError(entity, entityId, result.error);
    }
    throw toDataError(result.error, fallbackMessage);
  }
  if (result.data === null || typeof result.data !== "object" || Array.isArray(result.data)) {
    if (entityId) throw new StaleWriteError(entity, entityId);
    throw toDataError(new Error(fallbackMessage), fallbackMessage);
  }
  return result.data as unknown as T;
}

export function mapContentMetadata(row: ContentRow): ContentMetadata {
  return {
    id: row.id,
    chronicleId: row.chronicle_id,
    visibility: row.visibility,
    ownerId: row.owner_id,
    createdBy: row.created_by,
    revealAt: row.reveal_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
    archivedAt: row.archived_at,
  };
}

export function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

export function nextVersion<T extends ContentMetadata>(record: T): T {
  return {
    ...record,
    revision: record.revision + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function matchesVersion(record: ContentMetadata, revision: number, updatedAt?: string): boolean {
  return record.revision === revision && (!updatedAt || record.updatedAt === updatedAt);
}

export function paginate<T>(records: T[], limit = 100, offset = 0): T[] {
  return records.slice(Math.max(0, offset), Math.max(0, offset) + Math.min(Math.max(1, limit), 200));
}

export function toPageResult<T>(records: T[], pageSize = 25): PageResult<T> {
  const boundedSize = Math.min(Math.max(1, pageSize), 100);
  return {
    items: records.slice(0, boundedSize),
    hasMore: records.length > boundedSize,
  };
}

export function filterArchive<T extends { archivedAt: string | null }>(
  records: T[],
  archived: "exclude" | "include" | "only" = "exclude",
): T[] {
  if (archived === "include") return records;
  if (archived === "only") return records.filter((record) => record.archivedAt !== null);
  return records.filter((record) => record.archivedAt === null);
}

export function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter(Boolean))];
}

/** Quote literal patterns for PostgREST's raw OR grammar. */
export function textContainsFilter(columns: readonly string[], value: string): string {
  const pattern = `%${value.trim().replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
  return columns.map((column) => `${column}.ilike.${JSON.stringify(pattern)}`).join(",");
}
