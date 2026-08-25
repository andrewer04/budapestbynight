import { createClient } from "@supabase/supabase-js";
import {
  isLocalSupabaseBackend,
  isLoopbackHostname,
} from "../_shared/deployment.ts";

interface JsonError {
  error: string;
  code: string;
}

interface AttachmentMetadata {
  id: string;
  bucket_id: string;
  storage_path: string;
  file_name: string;
  mime_type: AllowedMime;
  size_bytes: number;
  uploader_id: string;
  upload_status: "pending" | "ready" | "rejected";
  archived_at: string | null;
}

type AllowedMime = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const PUBLIC_KEY =
  Deno.env.get("SUPABASE_ANON_KEY") ??
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  "";
const SERVICE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SUPABASE_SECRET_KEY") ??
  "";
const SITE_URL = Deno.env.get("SITE_URL") ?? "http://localhost:5173";
const UPLOAD_SCAN_URL = Deno.env.get("UPLOAD_SCAN_URL") ?? "";
const UPLOAD_SCAN_TOKEN = Deno.env.get("UPLOAD_SCAN_TOKEN") ?? "";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 128 * 1024;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const TYPE_BY_EXTENSION: Record<string, AllowedMime> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};
const BLOCKED_EXTENSION_SEGMENTS = new Set([
  "app", "bat", "bin", "cmd", "com", "cpl", "dll", "dmg", "exe", "hta",
  "html", "htm", "jar", "js", "jse", "lnk", "msi", "msp", "php", "ps1",
  "py", "scr", "sh", "svg", "vbe", "vbs", "wasm", "wsf",
]);

const configuredOrigins = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const siteOrigin = (() => {
  try {
    return new URL(SITE_URL).origin;
  } catch {
    return "";
  }
})();
const isLocalBackend = isLocalSupabaseBackend(SUPABASE_URL);
const isLoopbackOrigin = (origin: string): boolean => {
  try {
    return isLoopbackHostname(new URL(origin).hostname);
  } catch {
    return false;
  }
};
const allowedOrigins = new Set([
  ...(siteOrigin && (isLocalBackend || !isLoopbackOrigin(siteOrigin)) ? [siteOrigin] : []),
  ...(isLocalBackend ? ["http://localhost:5173", "http://127.0.0.1:5173"] : []),
  ...configuredOrigins,
]);

function isOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || allowedOrigins.has(origin);
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  return {
    ...(allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(
  request: Request,
  body: Record<string, unknown> | JsonError,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function fail(request: Request, status: number, code: string, error: string): Response {
  return json(request, { error, code }, status);
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  return /^Bearer\s+(.+)$/i.exec(header)?.[1] ?? null;
}

function startsWith(bytes: Uint8Array, expected: readonly number[]): boolean {
  return expected.every((byte, index) => bytes[index] === byte);
}

function endsWith(bytes: Uint8Array, expected: readonly number[]): boolean {
  const offset = bytes.length - expected.length;
  return offset >= 0 && expected.every((byte, index) => bytes[offset + index] === byte);
}

function validateFilename(name: string, expectedMime: AllowedMime): string | null {
  if (
    name.length < 1 || name.length > 255 ||
    /[\u0000-\u001f\u007f/\\]/.test(name) ||
    name === "." || name === ".."
  ) {
    return "The filename is invalid.";
  }

  const segments = name.toLowerCase().split(".");
  const extension = segments.length > 1 ? segments.at(-1) ?? "" : "";
  if (segments.slice(1, -1).some((segment) => BLOCKED_EXTENSION_SEGMENTS.has(segment))) {
    return "Executable or active-content filename segments are not allowed.";
  }
  if (TYPE_BY_EXTENSION[extension] !== expectedMime) {
    return "The filename extension does not match the attachment MIME type.";
  }
  return null;
}

function validatePdf(bytes: Uint8Array): string | null {
  if (!startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return "The file does not have a PDF signature.";
  }

  const text = new TextDecoder("latin1").decode(bytes);
  const normalizedNames = text.replace(/#([0-9a-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  );
  if (
    /\/(?:JavaScript|JS|Launch|EmbeddedFile|RichMedia|OpenAction|AA|XFA|AcroForm|SubmitForm|ImportData|GoToR|URI|Sound|Movie)\b/i
      .test(normalizedNames) ||
    /\/ObjStm\b|\/Type\s*\/Action\b/i.test(normalizedNames)
  ) {
    return "Active or embedded PDF content is not allowed.";
  }
  const eof = text.lastIndexOf("%%EOF");
  if (eof < 0 || !/^[\s\u0000]*$/.test(text.slice(eof + 5))) {
    return "The PDF is truncated or has trailing polyglot content.";
  }
  return null;
}

function validateFileBytes(bytes: Uint8Array, mime: AllowedMime): string | null {
  if (mime === "image/jpeg") {
    return startsWith(bytes, [0xff, 0xd8, 0xff]) && endsWith(bytes, [0xff, 0xd9])
      ? null
      : "The file is not a complete JPEG image.";
  }
  if (mime === "image/png") {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const iend = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
    return startsWith(bytes, signature) && endsWith(bytes, iend)
      ? null
      : "The file is not a complete PNG image.";
  }
  if (mime === "image/webp") {
    if (
      bytes.length < 12 || !startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) ||
      !startsWith(bytes.slice(8), [0x57, 0x45, 0x42, 0x50])
    ) {
      return "The file does not have a WebP signature.";
    }
    const declaredLength = new DataView(bytes.buffer, bytes.byteOffset + 4, 4).getUint32(0, true) + 8;
    return declaredLength === bytes.length ? null : "The WebP container length is invalid.";
  }
  return validatePdf(bytes);
}

async function scanUpload(file: File, mime: AllowedMime): Promise<"clean" | "rejected" | "unavailable"> {
  // Local development may use the structural validator alone. Non-local
  // deployments fail closed unless an operator configures a mature AV/CDR
  // service; this Edge Function never treats a browser MIME claim as a scan.
  if (!UPLOAD_SCAN_URL) return isLocalBackend ? "clean" : "unavailable";

  try {
    const response = await fetch(UPLOAD_SCAN_URL, {
      method: "POST",
      headers: {
        "Content-Type": mime,
        "X-Upload-Filename": encodeURIComponent(file.name),
        ...(UPLOAD_SCAN_TOKEN ? { Authorization: `Bearer ${UPLOAD_SCAN_TOKEN}` } : {}),
      },
      body: file,
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) return response.status >= 500 ? "unavailable" : "rejected";
    const result = await response.json() as { clean?: boolean };
    return result.clean === true ? "clean" : "rejected";
  } catch (error) {
    console.error("Upload scanner request failed", error);
    return "unavailable";
  }
}

async function rejectMetadata(
  adminClient: ReturnType<typeof createClient>,
  attachmentId: string,
  uploaderId: string,
): Promise<void> {
  const { error } = await adminClient.rpc("reject_attachment_upload", {
    p_attachment_id: attachmentId,
    p_uploader_id: uploaderId,
  });
  if (error) console.error("Failed to mark rejected attachment metadata", error);
}

if (!SUPABASE_URL || !PUBLIC_KEY || !SERVICE_KEY) {
  console.error("upload-attachment is missing required Supabase environment variables");
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (!isOriginAllowed(request)) {
    return fail(request, 403, "origin_not_allowed", "This browser origin is not allowed.");
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== "POST") {
    return fail(request, 405, "method_not_allowed", "Use POST for this endpoint.");
  }
  if (!SUPABASE_URL || !PUBLIC_KEY || !SERVICE_KEY) {
    return fail(request, 500, "server_misconfigured", "Upload service is not configured.");
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    return fail(request, 413, "payload_too_large", "The upload exceeds 10 MiB.");
  }

  const token = bearerToken(request);
  if (!token) return fail(request, 401, "unauthorized", "A signed-in user is required.");

  const callerClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const adminClient = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser(token);
  if (userError || !userData.user) {
    return fail(request, 401, "invalid_session", "The session is invalid or expired.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(request, 400, "invalid_form", "Use multipart form data with attachmentId and file.");
  }
  const attachmentId = form.get("attachmentId");
  const file = form.get("file");
  if (typeof attachmentId !== "string" || !UUID_PATTERN.test(attachmentId)) {
    return fail(request, 400, "invalid_attachment", "attachmentId must be a UUID.");
  }
  if (!(file instanceof File)) {
    return fail(request, 400, "missing_file", "A file is required.");
  }
  const { data, error: metadataError } = await callerClient
    .from("attachments")
    .select("id, bucket_id, storage_path, file_name, mime_type, size_bytes, uploader_id, upload_status, archived_at")
    .eq("id", attachmentId)
    .maybeSingle();
  const attachment = data as AttachmentMetadata | null;
  if (metadataError) {
    console.error("Attachment metadata lookup failed", metadataError);
    return fail(request, 500, "metadata_lookup_failed", "Attachment metadata could not be loaded.");
  }
  if (!attachment || attachment.archived_at !== null || attachment.upload_status !== "pending") {
    return fail(request, 404, "attachment_not_found", "Uploadable attachment metadata was not found.");
  }
  if (attachment.uploader_id !== userData.user.id) {
    return fail(request, 403, "wrong_uploader", "Only the metadata creator may upload this file.");
  }
  if (file.size < 1 || file.size > MAX_FILE_BYTES) {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 413, "invalid_size", "Files must be between 1 byte and 10 MiB.");
  }
  if (file.size !== attachment.size_bytes) {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 400, "size_mismatch", "The uploaded bytes do not match the declared size.");
  }

  const filenameError = validateFilename(attachment.file_name, attachment.mime_type);
  if (filenameError) {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 400, "filename_rejected", filenameError);
  }
  if (file.name !== attachment.file_name) {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 400, "name_mismatch", "The uploaded filename does not match its metadata.");
  }
  if (file.type && file.type !== "application/octet-stream" && file.type !== attachment.mime_type) {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 400, "mime_mismatch", "The browser MIME type does not match the metadata.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentError = validateFileBytes(bytes, attachment.mime_type);
  if (contentError) {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 400, "content_rejected", contentError);
  }

  const scanResult = await scanUpload(file, attachment.mime_type);
  if (scanResult === "unavailable") {
    return fail(request, 503, "scanner_unavailable", "File safety scanning is unavailable.");
  }
  if (scanResult === "rejected") {
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 400, "scan_rejected", "The file failed the safety scan.");
  }

  const upload = await adminClient.storage
    .from(attachment.bucket_id)
    .upload(attachment.storage_path, file, {
      contentType: attachment.mime_type,
      cacheControl: "3600",
      upsert: false,
    });
  if (upload.error) {
    console.error("Validated Storage upload failed", upload.error);
    return fail(
      request,
      upload.error.message.toLowerCase().includes("already exists") ? 409 : 500,
      "storage_upload_failed",
      "The validated file could not be stored.",
    );
  }

  const { error: bindError } = await adminClient.rpc("bind_validated_storage_object", {
    p_attachment_id: attachment.id,
    p_uploader_id: userData.user.id,
  });
  if (bindError) {
    console.error("Storage owner binding failed", bindError);
    const cleanup = await adminClient.storage.from(attachment.bucket_id).remove([attachment.storage_path]);
    if (cleanup.error) console.error("Failed upload cleanup also failed", cleanup.error);
    await rejectMetadata(adminClient, attachment.id, userData.user.id);
    return fail(request, 500, "owner_binding_failed", "The upload could not be authorized.");
  }

  return json(request, {
    ok: true,
    attachmentId: attachment.id,
    bucket: attachment.bucket_id,
    path: attachment.storage_path,
  }, 201);
});
