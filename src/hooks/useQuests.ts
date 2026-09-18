import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { QuestRecord, VersionStamp } from "../lib/models";
import { questService, type QuestInput, type QuestListOptions, type QuestPatch } from "../services/questService";
import { usePagedResource } from "./useAsyncResource";

export function useQuests(options: QuestListOptions = {}, enabled = true) {
  const { activeChronicle } = useChronicleContext();
  const { user } = useAuth();
  const { archived = "exclude", limit, offset, status, owner, query } = options;
  const load = useCallback((signal?: AbortSignal) => activeChronicle ? questService.listPage(activeChronicle.id, { archived, limit, offset, status, owner, query, signal }) : Promise.resolve({ items: [], hasMore: false }), [activeChronicle?.id, archived, limit, offset, owner, query, status]);
  const resource = usePagedResource<QuestRecord>(load, [load], "quests", {
    enabled,
    resourceKey: "quests",
    parameters: { archived, limit, offset, status, owner, query },
  });
  const create = useCallback(async (input: Omit<QuestInput, "chronicleId" | "createdBy">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await questService.create({ ...input, chronicleId: activeChronicle.id, createdBy: user.id }); resource.setData((items) => [record, ...items]); resource.invalidateRelated(); return record; }, [activeChronicle?.id, resource.invalidateRelated, resource.setData, user?.id]);
  const update = useCallback(async (id: string, patch: QuestPatch, expected: VersionStamp) => { const record = await questService.update(id, patch, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await questService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await questService.restore(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  return { ...resource, quests: resource.data, create, update, archive, restore };
}
