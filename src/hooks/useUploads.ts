import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { AttachmentRecord, VersionStamp } from "../lib/models";
import { uploadService, type AttachmentParent, type UploadInput } from "../services/uploadService";
import { useAsyncResource } from "./useAsyncResource";

export function useUploads(parent?: AttachmentParent, includeArchived = false, enabled = true) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const parentType = parent?.type; const parentId = parent?.id;
  const load = useCallback((signal?: AbortSignal) => activeChronicle ? uploadService.list(activeChronicle.id, parentType && parentId ? { type: parentType, id: parentId } as AttachmentParent : undefined, includeArchived, signal) : Promise.resolve([]), [activeChronicle?.id, includeArchived, parentId, parentType]);
  const resource = useAsyncResource<AttachmentRecord[]>(load, [], [load], "world", {
    enabled,
    resourceKey: "uploads",
    parameters: { includeArchived, parentId, parentType },
  });
  const upload = useCallback(async (input: Omit<UploadInput, "chronicleId" | "uploaderId">) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); const record = await uploadService.upload({ ...input, chronicleId: activeChronicle.id, uploaderId: user.id }); resource.setData((items) => [record, ...items]); return record; }, [activeChronicle?.id, resource.setData, user?.id]);
  const createSignedUrl = useCallback((attachment: AttachmentRecord) => uploadService.createSignedUrl(attachment), []);
  const archive = useCallback(async (id: string, expected: VersionStamp) => { const record = await uploadService.archive(id, expected); resource.setData((items) => items.map((item) => item.id === id ? record : item)); return record; }, [resource.setData]);
  return { ...resource, attachments: resource.data, upload, createSignedUrl, archive };
}
