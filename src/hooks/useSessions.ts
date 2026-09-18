import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { SessionRecord, VersionStamp } from "../lib/models";
import { sessionService, type SessionInput, type SessionListOptions, type SessionPatch } from "../services/sessionService";
import { usePagedResource } from "./useAsyncResource";

export function useSessions(options: SessionListOptions = {}, enabled = true) {
  const { activeChronicle } = useChronicleContext();
  const { user } = useAuth();
  const { archived = "exclude", limit, offset } = options;
  const load = useCallback((signal?: AbortSignal) => activeChronicle
    ? sessionService.listPage(activeChronicle.id, { archived, limit, offset, signal })
    : Promise.resolve({ items: [], hasMore: false }), [activeChronicle?.id, archived, limit, offset]);
  const resource = usePagedResource<SessionRecord>(load, [load], "sessions", {
    enabled,
    resourceKey: "sessions",
    parameters: { archived, limit, offset },
  });

  const create = useCallback(async (input: Omit<SessionInput, "chronicleId" | "createdBy">) => {
    if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first.");
    const record = await sessionService.create({ ...input, chronicleId: activeChronicle.id, createdBy: user.id });
    resource.setData((current) => [record, ...current]);
    resource.invalidateRelated();
    return record;
  }, [activeChronicle?.id, resource.invalidateRelated, resource.setData, user?.id]);

  const update = useCallback(async (id: string, patch: SessionPatch, expected: VersionStamp) => {
    const record = await sessionService.update(id, patch, expected);
    resource.setData((current) => current.map((item) => item.id === id ? record : item));
    resource.invalidateRelated();
    return record;
  }, [resource.invalidateRelated, resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await sessionService.archive(id, expected); resource.setData((current) => current.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await sessionService.restore(id, expected); resource.setData((current) => current.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);

  return { ...resource, sessions: resource.data, create, update, archive, restore };
}
