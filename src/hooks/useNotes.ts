import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { NoteRecord, VersionStamp } from "../lib/models";
import { noteService, type NoteInput, type NoteListOptions, type NotePatch } from "../services/noteService";
import { usePagedResource } from "./useAsyncResource";

export function useNotes(options: NoteListOptions = {}, enabled = true) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const { ownerId, query, archived = "exclude", limit, offset, pinned } = options;
  const load = useCallback((signal?: AbortSignal) => activeChronicle ? noteService.listPage(activeChronicle.id, { archived, limit, offset, pinned, ownerId, query, signal }) : Promise.resolve({ items: [], hasMore: false }), [activeChronicle?.id, archived, limit, offset, pinned, ownerId, query]);
  const resource = usePagedResource<NoteRecord>(load, [load], "notes", {
    enabled,
    resourceKey: "notes",
    parameters: { archived, limit, offset, pinned, ownerId, query },
  });
  const create = useCallback(async (input: Omit<NoteInput, "chronicleId" | "ownerId">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await noteService.create({ ...input, chronicleId: activeChronicle.id, ownerId: user.id }); resource.setData((items) => [record, ...items]); resource.invalidateRelated(); return record; }, [activeChronicle?.id, resource.invalidateRelated, resource.setData, user?.id]);
  const update = useCallback(async (id: string, patch: NotePatch, expected: VersionStamp) => { const record = await noteService.update(id, patch, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const setPinned = useCallback(async (id: string, pinnedValue: boolean, expected: VersionStamp) => { const record = await noteService.setPinned(id, pinnedValue, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await noteService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await noteService.restore(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); resource.invalidateRelated(); return record; }, [resource.invalidateRelated, resource.setData]);
  return { ...resource, notes: resource.data, create, update, setPinned, archive, restore };
}
