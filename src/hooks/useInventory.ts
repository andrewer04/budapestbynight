import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { InventoryRecord, VersionStamp } from "../lib/models";
import { inventoryService, type InventoryInput, type InventoryListOptions, type InventoryPatch } from "../services/inventoryService";
import { usePagedResource } from "./useAsyncResource";

export function useInventory(options: InventoryListOptions = {}, enabled = true) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const { ownerId, query, searchFields, archived = "exclude", limit, offset, scope = "all" } = options;
  const load = useCallback((signal?: AbortSignal) => activeChronicle ? inventoryService.listPage(activeChronicle.id, { archived, limit, offset, scope, ownerId, query, searchFields, signal }) : Promise.resolve({ items: [], hasMore: false }), [activeChronicle?.id, archived, limit, offset, scope, ownerId, query, searchFields]);
  const resource = usePagedResource<InventoryRecord>(load, [load], "inventory", {
    enabled,
    resourceKey: "inventory",
    parameters: { archived, limit, offset, scope, ownerId, query, searchFields },
  });
  const create = useCallback(async (input: Omit<InventoryInput, "chronicleId" | "createdBy">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await inventoryService.create({ ...input, chronicleId: activeChronicle.id, createdBy: user.id, ownerId: input.visibility === "private" ? input.ownerId ?? user.id : input.ownerId }); resource.setData((items) => [record, ...items]); resource.invalidateRelated(); return record; }, [activeChronicle?.id, resource.invalidateRelated, resource.setData, user?.id]);
  const update = useCallback(async (id: string, patch: InventoryPatch, expected: VersionStamp) => { const record = await inventoryService.update(id, patch, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await inventoryService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await inventoryService.restore(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  return { ...resource, inventory: resource.data, create, update, archive, restore };
}
