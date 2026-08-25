import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tables } from "../lib/database.types";
import { DataError } from "../lib/errors";
import type { AttachmentRecord } from "../lib/models";

const supabaseMock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));

vi.mock("../lib/supabase", () => ({
  isDemoMode: false,
  requireSupabase: supabaseMock.requireSupabase,
}));

import { uploadService } from "./uploadService";

const CHRONICLE_ID = "11111111-1111-4111-8111-111111111111";
const ATTACHMENT_ID = "22222222-2222-4222-8222-222222222222";
const UPLOADER_ID = "33333333-3333-4333-8333-333333333333";
const SESSION_ID = "44444444-4444-4444-8444-444444444444";
const CREATED_AT = "2026-08-25T12:00:00.000Z";
const pngSignature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function attachmentRow(
  uploadStatus: Tables<"attachments">["upload_status"] = "pending",
  overrides: Partial<Tables<"attachments">> = {},
): Tables<"attachments"> {
  return {
    id: ATTACHMENT_ID,
    chronicle_id: CHRONICLE_ID,
    visibility: "shared",
    owner_id: null,
    created_by: UPLOADER_ID,
    reveal_at: null,
    created_at: CREATED_AT,
    updated_at: CREATED_AT,
    revision: uploadStatus === "ready" ? 2 : 1,
    archived_at: null,
    kind: "handout",
    bucket_id: "chronicle-handouts",
    storage_path: `${CHRONICLE_ID}/${ATTACHMENT_ID}/court-map.png`,
    file_name: "court-map.png",
    mime_type: "image/png",
    size_bytes: pngSignature.byteLength,
    alt_text: "Court map",
    character_id: null,
    npc_id: null,
    location_id: null,
    session_id: SESSION_ID,
    quest_id: null,
    inventory_item_id: null,
    private_note_id: null,
    homebrew_rule_id: null,
    uploader_id: UPLOADER_ID,
    upload_status: uploadStatus,
    ...overrides,
  };
}

function attachmentRecord(uploadStatus: AttachmentRecord["uploadStatus"]): AttachmentRecord {
  const row = attachmentRow(uploadStatus);
  return {
    id: row.id,
    chronicleId: row.chronicle_id,
    visibility: row.visibility,
    ownerId: row.owner_id,
    createdBy: row.created_by,
    revealAt: row.reveal_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
    archivedAt: row.archived_at,
    kind: row.kind,
    uploadStatus: row.upload_status,
    entityType: "session",
    entityId: SESSION_ID,
    bucket: row.bucket_id,
    storagePath: row.storage_path,
    filename: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    altText: row.alt_text,
    uploaderId: row.uploader_id,
  };
}

function insertTable(row: Tables<"attachments">) {
  const single = vi.fn().mockResolvedValue({ data: row, error: null });
  const select = vi.fn().mockReturnValue({ single });
  const insert = vi.fn().mockReturnValue({ select });
  return { table: { insert }, insert, select, single };
}

function selectSingleQuery(row: Tables<"attachments">) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn().mockResolvedValue({ data: row, error: null }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function archiveQuery(result: { data: unknown; error: unknown }) {
  const query = {
    eq: vi.fn(),
    then: (
      resolve: (value: typeof result) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  };
  query.eq.mockReturnValue(query);
  return query;
}

function uploadInput() {
  return {
    chronicleId: CHRONICLE_ID,
    uploaderId: UPLOADER_ID,
    file: new File([pngSignature], "court-map.png", { type: "image/png" }),
    kind: "handout" as const,
    parent: { type: "session" as const, id: SESSION_ID },
    altText: "  Court map  ",
    visibility: "shared" as const,
  };
}

describe("uploadService production contract", () => {
  beforeEach(() => {
    supabaseMock.requireSupabase.mockReset();
    vi.spyOn(crypto, "randomUUID").mockReturnValue(ATTACHMENT_ID);
  });

  it("creates pending metadata at the immutable path, invokes multipart validation, and reloads the ready row", async () => {
    const pending = attachmentRow("pending");
    const ready = attachmentRow("ready", { updated_at: "2026-08-25T12:01:00.000Z" });
    const inserted = insertTable(pending);
    const readyQuery = selectSingleQuery(ready);
    const invoke = vi.fn().mockResolvedValue({ data: { ok: true }, error: null });
    const storageFrom = vi.fn();
    const from = vi.fn()
      .mockReturnValueOnce(inserted.table)
      .mockReturnValueOnce(readyQuery);
    supabaseMock.requireSupabase.mockReturnValue({
      from,
      functions: { invoke },
      storage: { from: storageFrom },
    });

    const attachment = await uploadService.upload(uploadInput());

    expect(inserted.insert).toHaveBeenCalledWith({
      id: ATTACHMENT_ID,
      chronicle_id: CHRONICLE_ID,
      created_by: UPLOADER_ID,
      uploader_id: UPLOADER_ID,
      kind: "handout",
      bucket_id: "chronicle-handouts",
      storage_path: `${CHRONICLE_ID}/${ATTACHMENT_ID}/court-map.png`,
      file_name: "court-map.png",
      mime_type: "image/png",
      size_bytes: pngSignature.byteLength,
      alt_text: "Court map",
      visibility: "shared",
      owner_id: null,
      reveal_at: null,
      session_id: SESSION_ID,
    });
    expect(pending.upload_status).toBe("pending");

    expect(invoke).toHaveBeenCalledTimes(1);
    const [functionName, options] = invoke.mock.calls[0]!;
    expect(functionName).toBe("upload-attachment");
    expect(options.body).toBeInstanceOf(FormData);
    const body = options.body as FormData;
    expect(body.get("attachmentId")).toBe(ATTACHMENT_ID);
    expect(body.get("file")).toBeInstanceOf(File);
    expect((body.get("file") as File).name).toBe("court-map.png");
    expect(storageFrom).not.toHaveBeenCalled();

    expect(from).toHaveBeenNthCalledWith(2, "attachments");
    expect(readyQuery.eq.mock.calls).toEqual([
      ["id", ATTACHMENT_ID],
      ["upload_status", "ready"],
    ]);
    expect(attachment).toMatchObject({
      id: ATTACHMENT_ID,
      uploadStatus: "ready",
      revision: 2,
      updatedAt: "2026-08-25T12:01:00.000Z",
      storagePath: `${CHRONICLE_ID}/${ATTACHMENT_ID}/court-map.png`,
    });
  });

  it("best-effort archives rejected metadata and exposes only the safe upload error", async () => {
    const pending = attachmentRow("pending");
    const inserted = insertTable(pending);
    const cleanup = archiveQuery({ data: null, error: { message: "cleanup also failed" } });
    const update = vi.fn().mockReturnValue(cleanup);
    const from = vi.fn()
      .mockReturnValueOnce(inserted.table)
      .mockReturnValueOnce({ update });
    const invoke = vi.fn().mockResolvedValue({
      data: { ok: false },
      error: { message: "scanner detail that must not reach the UI" },
    });
    const storageFrom = vi.fn();
    supabaseMock.requireSupabase.mockReturnValue({
      from,
      functions: { invoke },
      storage: { from: storageFrom },
    });

    let thrown: unknown;
    try {
      await uploadService.upload(uploadInput());
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DataError);
    expect(thrown).toMatchObject({
      code: "upload",
      userMessage: "The file did not pass the secure upload checks. Verify its format and try again.",
      retryable: false,
    });
    expect((thrown as Error).message).not.toContain("scanner detail");
    expect(update).toHaveBeenCalledWith({ archived_at: expect.any(String) });
    expect(cleanup.eq.mock.calls).toEqual([
      ["id", ATTACHMENT_ID],
      ["revision", 1],
    ]);
    expect(storageFrom).not.toHaveBeenCalled();
  });

  it("lists only ready attachments before applying archive and parent filters", async () => {
    const ready = attachmentRow("ready");
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      is: vi.fn(),
      order: vi.fn().mockResolvedValue({ data: [ready], error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    const from = vi.fn().mockReturnValue(query);
    supabaseMock.requireSupabase.mockReturnValue({ from });

    const attachments = await uploadService.list(
      CHRONICLE_ID,
      { type: "session", id: SESSION_ID },
      false,
    );

    expect(query.eq.mock.calls).toEqual([
      ["chronicle_id", CHRONICLE_ID],
      ["upload_status", "ready"],
      ["session_id", SESSION_ID],
    ]);
    expect(query.is).toHaveBeenCalledWith("archived_at", null);
    expect(query.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(attachments).toHaveLength(1);
    expect(attachments[0]?.uploadStatus).toBe("ready");
  });

  it.each(["pending", "rejected"] as const)("rejects %s attachments before requesting a signed URL", async (uploadStatus) => {
    await expect(uploadService.createSignedUrl(attachmentRecord(uploadStatus))).rejects.toMatchObject({
      code: "permission_denied",
    });
    expect(supabaseMock.requireSupabase).not.toHaveBeenCalled();
  });

  it("uses the fixed-lifetime signer without granting the browser direct Storage signing", async () => {
    const invoke = vi.fn().mockResolvedValue({
      data: {
        signedUrl: "https://project.supabase.co/storage/v1/object/sign/chronicle-handouts/file?token=signed",
        expiresIn: 300,
        expiresAt: "2026-08-25T12:05:00.000Z",
      },
      error: null,
    });
    const storageFrom = vi.fn();
    supabaseMock.requireSupabase.mockReturnValue({ functions: { invoke }, storage: { from: storageFrom } });

    const url = await uploadService.createSignedUrl(attachmentRecord("ready"));

    expect(invoke).toHaveBeenCalledWith("sign-attachment-url", {
      body: { attachmentId: ATTACHMENT_ID },
    });
    expect(storageFrom).not.toHaveBeenCalled();
    expect(url).toContain("token=signed");
  });

  it("fails closed when the signer does not confirm its fixed 300-second contract", async () => {
    const invoke = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://example.test/file", expiresIn: 86_400 },
      error: null,
    });
    supabaseMock.requireSupabase.mockReturnValue({ functions: { invoke } });

    await expect(uploadService.createSignedUrl(attachmentRecord("ready"))).rejects.toMatchObject({
      code: "unknown",
      userMessage: "The file could not be opened securely. Try again.",
    });
  });

  it("preserves signer HTTP permission status as a non-retryable typed error", async () => {
    const invoke = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "Edge Function returned a non-2xx status code" },
      response: { status: 403 },
    });
    supabaseMock.requireSupabase.mockReturnValue({ functions: { invoke } });

    await expect(uploadService.createSignedUrl(attachmentRecord("ready"))).rejects.toMatchObject({
      code: "permission_denied",
      status: 403,
      retryable: false,
    });
  });
});
