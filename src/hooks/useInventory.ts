import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { InventoryRecord, VersionStamp } from "../lib/models";
import { inventoryService, type InventoryInput, type InventoryListOptions, type InventoryPatch } from "../services/inventoryService";
import { useAsyncResource } from "./useAsyncResource";

export function useInventory(options: InventoryListOptions = {}) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const { archived = "exclude", limit, offset, scope = "all" } = options;
  const load = useCallback(() => activeChronicle ? inventoryService.list(activeChronicle.id, { archived, limit, offset, scope }) : Promise.resolve([]), [activeChronicle?.id, archived, limit, offset, scope]);
  const resource = useAsyncResource<InventoryRecord[]>(load, [], [load], "inventory");
  const create = useCallback(async (input: Omit<InventoryInput, "chronicleId" | "createdBy">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await inventoryService.create({ ...input, chronicleId: activeChronicle.id, createdBy: user.id, ownerId: input.visibility === "private" ? input.ownerId ?? user.id : input.ownerId }); resource.setData((items) => [record, ...items]); return record; }, [activeChronicle?.id, resource.setData, user?.id]);
  const update = useCallback(async (id: string, patch: InventoryPatch, expected: VersionStamp) => { const record = await inventoryService.update(id, patch, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await inventoryService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await inventoryService.restore(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  return { ...resource, inventory: resource.data, create, update, archive, restore };
}
