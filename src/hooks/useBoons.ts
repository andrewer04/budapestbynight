import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { BoonRecord, VersionStamp } from "../lib/models";
import { boonService, type BoonInput, type BoonListOptions, type BoonPatch } from "../services/boonService";
import { useAsyncResource } from "./useAsyncResource";

export function useBoons(options: BoonListOptions = {}) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const { archived = "exclude", limit, offset, status, subjectId } = options;
  const load = useCallback(() => activeChronicle ? boonService.list(activeChronicle.id, { archived, limit, offset, status, subjectId }) : Promise.resolve([]), [activeChronicle?.id, archived, limit, offset, status, subjectId]);
  const resource = useAsyncResource<BoonRecord[]>(load, [], [load], "boons");
  const create = useCallback(async (input: Omit<BoonInput, "chronicleId" | "createdBy">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await boonService.create({ ...input, chronicleId: activeChronicle.id, createdBy: user.id }); resource.setData((items) => [record, ...items]); return record; }, [activeChronicle?.id, resource.setData, user?.id]);
  const update = useCallback(async (id: string, patch: BoonPatch, expected: VersionStamp) => { const record = await boonService.update(id, patch, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const fulfill = useCallback(async (id: string, expected: VersionStamp) => { const record = await boonService.fulfill(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await boonService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await boonService.restore(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  return { ...resource, boons: resource.data, create, update, fulfill, archive, restore };
}
