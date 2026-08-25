import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { NoteRecord, VersionStamp } from "../lib/models";
import { noteService, type NoteInput, type NoteListOptions, type NotePatch } from "../services/noteService";
import { useAsyncResource } from "./useAsyncResource";

export function useNotes(options: NoteListOptions = {}) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const { archived = "exclude", limit, offset, pinned } = options;
  const load = useCallback(() => activeChronicle ? noteService.list(activeChronicle.id, { archived, limit, offset, pinned }) : Promise.resolve([]), [activeChronicle?.id, archived, limit, offset, pinned]);
  const resource = useAsyncResource<NoteRecord[]>(load, [], [load], "notes");
  const create = useCallback(async (input: Omit<NoteInput, "chronicleId" | "ownerId">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await noteService.create({ ...input, chronicleId: activeChronicle.id, ownerId: user.id }); resource.setData((items) => [record, ...items]); return record; }, [activeChronicle?.id, resource.setData, user?.id]);
  const update = useCallback(async (id: string, patch: NotePatch, expected: VersionStamp) => { const record = await noteService.update(id, patch, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const setPinned = useCallback(async (id: string, pinnedValue: boolean, expected: VersionStamp) => { const record = await noteService.setPinned(id, pinnedValue, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await noteService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  const restore = useCallback(async (id: string, expected: VersionStamp) => { const record = await noteService.restore(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  return { ...resource, notes: resource.data, create, update, setPinned, archive, restore };
}
