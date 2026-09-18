import { queryClient } from "./queryClient";
import type { WorldData } from "../services/worldService";

type Collection = Exclude<keyof WorldData, "subjects" | "hasMore">;
type RecordValue = WorldData[Collection][number];
const searchFields: Record<Collection, readonly string[]> = {
  npcs: ["name", "alias", "faction", "relationship"], locations: ["name", "district", "description"],
  characters: ["name", "clan", "description"], rules: ["title", "category", "body"], wishlist: ["name", "category"],
};
const detailKeys: Record<Collection, string> = {
  npcs: "npc-detail", locations: "location-detail", characters: "character-detail", rules: "rule-detail", wishlist: "wishlist-detail",
};

/** Update only existing caches in the mutation's original access scope. */
export function cacheWorldRecord(scope: readonly string[], collection: Collection, record: RecordValue) {
  const queries = queryClient.getQueryCache().findAll({ queryKey: scope });
  for (const query of queries) {
    const key = query.queryKey[4];
    const params = query.queryKey[5] as { id?: string; collections?: string; archived?: string; query?: string; offset?: number; limit?: number };
    const current = query.state.data;
    if (!current) continue;
    let next: unknown = current;
    if (key === "world") {
      const world = current as WorldData;
      const rows = world[collection] as RecordValue[];
      if (!rows) continue;
      const hasRecord = rows.some((row) => row.id === record.id);
      const selected = !params.collections || params.collections === "all" || params.collections.split(",").includes(collection);
      const matchesArchive = params.archived === "include" || (params.archived === "only" ? Boolean(record.archivedAt) : !record.archivedAt);
      const matchesSearch = !params.query?.trim() || Object.entries(record).some(([field, value]) => searchFields[collection].includes(field) && typeof value === "string" && value.toLocaleLowerCase().includes(params.query!.trim().toLocaleLowerCase()));
      const visible = selected && matchesArchive && matchesSearch;
      const updated = rows.flatMap((row) => row.id === record.id ? visible ? [record] : [] : [row]);
      if (!hasRecord && visible && !params.offset) updated.unshift(record);
      next = { ...world, [collection]: params.limit ? updated.slice(0, params.limit) : updated };
    } else if (key === detailKeys[collection] && params.id === record.id) {
      next = record;
    } else if (key === `related-${collection}` && Array.isArray(current)) {
      next = current.map((row: RecordValue) => row.id === record.id ? record : row);
    } else if (key === "shell" && collection === "characters") {
      const shell = current as { primaryCharacter?: RecordValue };
      if (shell.primaryCharacter?.id === record.id) next = { ...shell, primaryCharacter: record };
    }
    if (next !== current) {
      // A read started before the write must not replace its newer revision.
      void queryClient.cancelQueries({ queryKey: query.queryKey, exact: true });
      queryClient.setQueryData(query.queryKey, next);
    }
  }
}
