type SnakeToCamelCase<Value extends string> = Value extends `${infer Head}_${infer Tail}`
  ? `${Head}${Capitalize<SnakeToCamelCase<Tail>>}`
  : Value;

type CamelToSnakeCase<Value extends string> = Value extends `${infer First}${infer Rest}`
  ? First extends Lowercase<First>
    ? `${First}${CamelToSnakeCase<Rest>}`
    : `_${Lowercase<First>}${CamelToSnakeCase<Rest>}`
  : Value;

export type CamelizedKeys<T> = T extends Date
  ? T
  : T extends readonly (infer Item)[]
    ? CamelizedKeys<Item>[]
    : T extends object
      ? {
          [Key in keyof T as Key extends string ? SnakeToCamelCase<Key> : Key]: CamelizedKeys<T[Key]>;
        }
      : T;

export type SnakeCasedKeys<T> = T extends Date
  ? T
  : T extends readonly (infer Item)[]
    ? SnakeCasedKeys<Item>[]
    : T extends object
      ? {
          [Key in keyof T as Key extends string
            ? CamelToSnakeCase<Key> extends `_${infer Trimmed}`
              ? Trimmed
              : CamelToSnakeCase<Key>
            : Key]: SnakeCasedKeys<T[Key]>;
        }
      : T;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function snakeToCamel(value: string): string {
  return value.replace(/_([a-z\d])/g, (_, character: string) => character.toLocaleUpperCase());
}

function camelToSnake(value: string): string {
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .replace(/([a-z\d])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

function transformKeys(value: unknown, keyTransform: (key: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => transformKeys(item, keyTransform));
  if (!isPlainRecord(value)) return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      keyTransform(key),
      transformKeys(child, keyTransform),
    ]),
  );
}

/** Converts Supabase/Postgres-shaped JSON objects to UI-friendly camelCase keys. */
export function camelizeKeysDeep<T>(value: T): CamelizedKeys<T> {
  return transformKeys(value, snakeToCamel) as CamelizedKeys<T>;
}

/** Converts UI mutation payloads to Postgres-compatible snake_case keys. */
export function snakeCaseKeysDeep<T>(value: T): SnakeCasedKeys<T> {
  return transformKeys(value, camelToSnake) as SnakeCasedKeys<T>;
}

export function indexById<T extends { id: string }>(records: readonly T[]): ReadonlyMap<string, T> {
  return new Map(records.map((record) => [record.id, record]));
}

/** Resolves IDs in relationship-table order and quietly skips deleted/missing records. */
export function resolveRelatedRecords<T extends { id: string }>(
  ids: readonly string[],
  records: readonly T[] | ReadonlyMap<string, T>,
): T[] {
  const lookup: ReadonlyMap<string, T> = Array.isArray(records)
    ? indexById(records as readonly T[])
    : (records as ReadonlyMap<string, T>);
  return ids.flatMap((id) => {
    const record = lookup.get(id);
    return record ? [record] : [];
  });
}

export function groupBy<T, Key extends PropertyKey>(
  records: readonly T[],
  keyFor: (record: T) => Key,
): Map<Key, T[]> {
  const groups = new Map<Key, T[]>();
  for (const record of records) {
    const key = keyFor(record);
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return groups;
}

function timestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Sorts a copy newest-first while placing null or invalid timestamps last. */
export function sortByUpdatedAtDesc<T extends { updatedAt?: string | null }>(
  records: readonly T[],
): T[] {
  return records
    .map((record, originalIndex) => ({ record, originalIndex, time: timestamp(record.updatedAt) }))
    .sort((left, right) => {
      if (left.time === null && right.time === null) return left.originalIndex - right.originalIndex;
      if (left.time === null) return 1;
      if (right.time === null) return -1;
      return right.time - left.time || left.originalIndex - right.originalIndex;
    })
    .map(({ record }) => record);
}

export interface PlayerVisiblePartition<T> {
  shared: T[];
  private: T[];
}

/**
 * Separates already-authorized records for shared/private player screens.
 * It excludes another owner's private records but is not a replacement for RLS.
 */
export function partitionPlayerVisibleRecords<
  T extends { visibility: "shared" | "private"; ownerId?: string | null },
>(records: readonly T[], userId: string): PlayerVisiblePartition<T> {
  const partition: PlayerVisiblePartition<T> = { shared: [], private: [] };
  for (const record of records) {
    if (record.visibility === "shared") partition.shared.push(record);
    else if (record.ownerId === userId) partition.private.push(record);
  }
  return partition;
}
