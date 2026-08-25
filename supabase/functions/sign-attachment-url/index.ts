import { createClient } from "@supabase/supabase-js";
import { ATTACHMENT_SIGNED_URL_TTL_SECONDS } from "../_shared/attachment-signing.ts";
import {
  isLocalSupabaseBackend,
  isLoopbackHostname,
} from "../_shared/deployment.ts";

interface RequestBody {
  attachmentId?: string;
}

interface AttachmentMetadata {
  id: string;
  bucket_id: string;
  storage_path: string;
  upload_status: "pending" | "ready" | "rejected";
  archived_at: string | null;
}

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
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isLocalBackend = isLocalSupabaseBackend(SUPABASE_URL);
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
const allowedOrigins = new Set([
  ...(siteOrigin && (isLocalBackend || !isLoopbackHostname(new URL(siteOrigin).hostname))
    ? [siteOrigin]
    : []),
  ...(isLocalBackend ? ["http://localhost:5173", "http://127.0.0.1:5173"] : []),
  ...configuredOrigins,
]);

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

function json(request: Request, body: Record<string, unknown>, status = 200): Response {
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
  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "");
  return match?.[1] ?? null;
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("origin");
  if (origin !== null && !allowedOrigins.has(origin)) {
    return fail(request, 403, "origin_not_allowed", "This browser origin is not allowed.");
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== "POST") {
    return fail(request, 405, "method_not_allowed", "Use POST for this endpoint.");
  }
  if (!SUPABASE_URL || !PUBLIC_KEY || !SERVICE_KEY) {
    return fail(request, 500, "server_misconfigured", "Attachment signing is not configured.");
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 4096) {
    return fail(request, 413, "payload_too_large", "Request body is too large.");
  }

  const token = bearerToken(request);
  if (!token) return fail(request, 401, "unauthorized", "A signed-in user is required.");

  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return fail(request, 400, "invalid_json", "Request body must be valid JSON.");
  }
  if (typeof body.attachmentId !== "string" || !UUID_PATTERN.test(body.attachmentId)) {
    return fail(request, 400, "invalid_attachment", "attachmentId must be a UUID.");
  }

  const callerClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser(token);
  if (userError || !userData.user) {
    return fail(request, 401, "invalid_session", "The session is invalid or expired.");
  }

  // This query intentionally uses the caller client. Attachment RLS rechecks
  // active membership, attachment visibility, ready state, and current parent
  // visibility before any service-role signing operation is possible.
  const { data, error: metadataError } = await callerClient
    .from("attachments")
    .select("id, bucket_id, storage_path, upload_status, archived_at")
    .eq("id", body.attachmentId)
    .maybeSingle();
  const attachment = data as AttachmentMetadata | null;
  if (metadataError) {
    console.error("Attachment authorization lookup failed", metadataError);
    return fail(request, 500, "authorization_failed", "Attachment access could not be checked.");
  }
  if (!attachment || attachment.upload_status !== "ready" || attachment.archived_at !== null) {
    return fail(request, 404, "attachment_not_found", "An accessible ready attachment was not found.");
  }

  const adminClient = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signed, error: signError } = await adminClient.storage
    .from(attachment.bucket_id)
    .createSignedUrl(attachment.storage_path, ATTACHMENT_SIGNED_URL_TTL_SECONDS);
  if (signError || !signed?.signedUrl) {
    console.error("Attachment URL signing failed", signError);
    return fail(request, 500, "sign_failed", "Attachment access URL could not be created.");
  }

  return json(request, {
    signedUrl: signed.signedUrl,
    expiresIn: ATTACHMENT_SIGNED_URL_TTL_SECONDS,
    expiresAt: new Date(
      Date.now() + ATTACHMENT_SIGNED_URL_TTL_SECONDS * 1000,
    ).toISOString(),
  });
});
