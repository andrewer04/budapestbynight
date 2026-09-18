import type { ContentVisibility, Tables, TablesInsert } from "../lib/database.types";
import type { AttachmentRecord, VersionStamp } from "../lib/models";
import { DataError, toDataError, toFunctionDataError, validationError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { validateUpload } from "../utils/uploads";
import { getDemoState, updateDemoState } from "./demoStore";
import { mapContentMetadata, requireUpdatedRow, unwrap } from "./serviceUtils";

export type AttachmentParent =
  | { type: "character"; id: string }
  | { type: "npc"; id: string }
  | { type: "location"; id: string }
  | { type: "session"; id: string }
  | { type: "quest"; id: string }
  | { type: "inventory_item"; id: string }
  | { type: "private_note"; id: string }
  | { type: "homebrew_rule"; id: string };

export interface UploadInput {
  chronicleId: string;
  uploaderId: string;
  file: File;
  kind: Tables<"attachments">["kind"];
  parent?: AttachmentParent;
  altText?: string | null;
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

const BUCKET_BY_KIND = {
  portrait: "chronicle-portraits",
  location_image: "chronicle-location-images",
  handout: "chronicle-handouts",
} as const;

const demoUploadFiles = new Map<string, Blob>();

export const uploadService = {
  async list(chronicleId: string, parent?: AttachmentParent, includeArchived = false, signal?: AbortSignal): Promise<AttachmentRecord[]> {
    if (isDemoMode) {
      return getDemoState().attachments.filter((attachment) =>
        attachment.chronicleId === chronicleId &&
        (includeArchived || !attachment.archivedAt) &&
        (!parent || (attachment.entityType === parent.type && attachment.entityId === parent.id)),
      );
    }
    const client = requireSupabase();
    let query = client.from("attachments").select("*").eq("chronicle_id", chronicleId).eq("upload_status", "ready");
    if (!includeArchived) query = query.is("archived_at", null);
    if (parent) query = query.eq(parentColumn(parent.type), parent.id);
    if (signal) query = query.abortSignal(signal);
    return unwrap(await query.order("created_at", { ascending: false }), "Could not load attachments.").map(mapAttachment);
  },

  async findByStoragePath(chronicleId: string, storagePath: string, signal?: AbortSignal): Promise<AttachmentRecord | null> {
    if (isDemoMode) {
      return getDemoState().attachments.find((record) =>
        record.chronicleId === chronicleId && record.storagePath === storagePath && !record.archivedAt
      ) ?? null;
    }
    let query = requireSupabase()
      .from("attachments")
      .select("*")
      .eq("chronicle_id", chronicleId)
      .eq("storage_path", storagePath)
      .eq("upload_status", "ready")
      .is("archived_at", null)
    if (signal) query = query.abortSignal(signal);
    const result = await query.maybeSingle();
    if (result.error) throw toDataError(result.error, "Could not load the profile image.");
    return result.data ? mapAttachment(result.data) : null;
  },

  async upload(input: UploadInput): Promise<AttachmentRecord> {
    const validation = await validateUpload({
      name: input.file.name,
      size: input.file.size,
      type: input.file.type,
      slice: (start, end) => ({ arrayBuffer: () => input.file.slice(start, end).arrayBuffer() }),
    });
    if (!validation.ok) throw validationError(validation.issues[0]?.message ?? "The file is not allowed.", validation.issues);
    const mimeType = validation.value.mimeType;
    const bucket = BUCKET_BY_KIND[input.kind];
    if ((input.kind === "portrait" || input.kind === "location_image") && mimeType === "application/pdf") {
      throw new DataError({ code: "upload", message: "Portraits and location images must be JPEG, PNG, or WebP.", retryable: false });
    }
    const attachmentId = crypto.randomUUID();
    const filename = validation.value.name;
    const path = `${input.chronicleId}/${attachmentId}/${filename}`;
    const metadata: TablesInsert<"attachments"> = {
      id: attachmentId,
      chronicle_id: input.chronicleId,
      created_by: input.uploaderId,
      uploader_id: input.uploaderId,
      kind: input.kind,
      bucket_id: bucket,
      storage_path: path,
      file_name: filename,
      mime_type: mimeType,
      size_bytes: input.file.size,
      alt_text: input.altText?.trim() || null,
      visibility: input.visibility ?? "shared",
      owner_id: input.ownerId ?? null,
      reveal_at: input.revealAt ?? null,
      ...parentColumns(input.parent),
    };

    if (isDemoMode) {
      const now = new Date().toISOString();
      const record = mapAttachment({
        ...metadata,
        id: attachmentId,
        owner_id: metadata.owner_id ?? null,
        created_by: input.uploaderId,
        reveal_at: metadata.reveal_at ?? null,
        created_at: now,
        updated_at: now,
        revision: 1,
        archived_at: null,
        upload_status: "ready",
        alt_text: metadata.alt_text ?? null,
        character_id: metadata.character_id ?? null,
        npc_id: metadata.npc_id ?? null,
        location_id: metadata.location_id ?? null,
        session_id: metadata.session_id ?? null,
        quest_id: metadata.quest_id ?? null,
        inventory_item_id: metadata.inventory_item_id ?? null,
        private_note_id: metadata.private_note_id ?? null,
        homebrew_rule_id: metadata.homebrew_rule_id ?? null,
      } as Tables<"attachments">);
      demoUploadFiles.set(attachmentId, input.file);
      updateDemoState("world", (state) => ({ ...state, attachments: [record, ...state.attachments] }));
      return record;
    }

    const client = requireSupabase();
    const row = unwrap(await client.from("attachments").insert(metadata).select("*").single(), "Could not create attachment metadata.");
    const body = new FormData();
    body.set("attachmentId", row.id);
    body.set("file", input.file, filename);
    const upload = await client.functions.invoke<{ ok?: boolean }>("upload-attachment", { body });
    if (upload.error || upload.data?.ok !== true) {
      await client.from("attachments").update({ archived_at: new Date().toISOString() }).eq("id", row.id).eq("revision", row.revision);
      throw new DataError({
        code: "upload",
        message: upload.error?.message ?? "The validated upload endpoint rejected the file.",
        userMessage: "The file did not pass the secure upload checks. Verify its format and try again.",
        retryable: false,
        cause: upload.error,
      });
    }
    const readyRow = unwrap(
      await client.from("attachments").select("*").eq("id", row.id).eq("upload_status", "ready").single(),
      "The uploaded attachment could not be loaded.",
    );
    return mapAttachment(readyRow);
  },

  async createSignedUrl(attachment: AttachmentRecord): Promise<string> {
    if (attachment.uploadStatus !== "ready") {
      throw new DataError({ code: "permission_denied", message: "Only validated attachments may be opened." });
    }
    if (isDemoMode) {
      return URL.createObjectURL(demoUploadFiles.get(attachment.id) ?? new Blob([], { type: attachment.mimeType }));
    }
    const result = await requireSupabase().functions.invoke<{
      signedUrl?: unknown;
      expiresIn?: unknown;
      expiresAt?: unknown;
    }>("sign-attachment-url", { body: { attachmentId: attachment.id } });
    if (result.error) throw await toFunctionDataError(result.error, result.response, "Could not authorize the file download.");
    if (typeof result.data?.signedUrl !== "string" || result.data.expiresIn !== 300) {
      throw new DataError({
        code: "unknown",
        message: "The signed attachment endpoint returned an invalid response.",
        userMessage: "The file could not be opened securely. Try again.",
      });
    }
    return result.data.signedUrl;
  },

  async archive(attachmentId: string, expected: VersionStamp): Promise<AttachmentRecord> {
    if (isDemoMode) {
      const current = getDemoState().attachments.find((attachment) => attachment.id === attachmentId);
      if (!current || current.revision !== expected.revision) throw new DataError({ code: "conflict", message: "The attachment changed before it was archived." });
      const next = { ...current, archivedAt: new Date().toISOString(), revision: current.revision + 1, updatedAt: new Date().toISOString() };
      updateDemoState("world", (state) => ({ ...state, attachments: state.attachments.map((attachment) => attachment.id === attachmentId ? next : attachment) }));
      return next;
    }
    const client = requireSupabase();
    let query = client.from("attachments").update({ archived_at: new Date().toISOString() }).eq("id", attachmentId).eq("revision", expected.revision);
    if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
    return mapAttachment(requireUpdatedRow(await query.select("*").maybeSingle(), "attachment", attachmentId));
  },
};

function mapAttachment(row: Tables<"attachments">): AttachmentRecord {
  const parent = attachmentParent(row);
  return {
    ...mapContentMetadata(row),
    kind: row.kind,
    uploadStatus: row.upload_status,
    entityType: parent?.type ?? "chronicle",
    entityId: parent?.id ?? row.chronicle_id,
    bucket: row.bucket_id,
    storagePath: row.storage_path,
    filename: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    altText: row.alt_text,
    uploaderId: row.uploader_id,
  };
}

function parentColumn(type: AttachmentParent["type"]): keyof Tables<"attachments"> {
  return type === "inventory_item" ? "inventory_item_id" : type === "private_note" ? "private_note_id" : type === "homebrew_rule" ? "homebrew_rule_id" : `${type}_id` as keyof Tables<"attachments">;
}

function parentColumns(parent?: AttachmentParent): Partial<TablesInsert<"attachments">> {
  return parent ? { [parentColumn(parent.type)]: parent.id } : {};
}

function attachmentParent(row: Tables<"attachments">): AttachmentParent | null {
  const entries: Array<[AttachmentParent["type"], string | null]> = [
    ["character", row.character_id], ["npc", row.npc_id], ["location", row.location_id], ["session", row.session_id],
    ["quest", row.quest_id], ["inventory_item", row.inventory_item_id], ["private_note", row.private_note_id], ["homebrew_rule", row.homebrew_rule_id],
  ];
  const match = entries.find(([, id]) => id !== null);
  return match?.[1] ? { type: match[0], id: match[1] } as AttachmentParent : null;
}
