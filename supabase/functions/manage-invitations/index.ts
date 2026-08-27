import { createClient } from "@supabase/supabase-js";
import {
  isLocalSupabaseBackend,
  isLoopbackHostname,
  validatedInviteRedirect,
} from "../_shared/deployment.ts";

type AppRole = "player" | "storyteller" | "administrator";
type Action = "invite" | "resend" | "revoke" | "set_role";

interface RequestBody {
  action?: Action;
  chronicleId?: string;
  email?: string;
  role?: AppRole;
  characterId?: string | null;
  userId?: string;
}

interface JsonError {
  error: string;
  code: string;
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

const isLocalBackend = isLocalSupabaseBackend(SUPABASE_URL);
const configuredRedirect =
  Deno.env.get("INVITE_REDIRECT_URL") ?? Deno.env.get("SITE_URL") ?? "";
const INVITE_REDIRECT_URL = configuredRedirect ||
  (isLocalBackend ? "http://localhost:5173/auth/callback" : "");
const redirectUrl = validatedInviteRedirect(INVITE_REDIRECT_URL, isLocalBackend);
const isRedirectConfigured = redirectUrl !== null;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const APP_ROLES = new Set<AppRole>([
  "player",
  "storyteller",
  "administrator",
]);

const configuredOrigins = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const siteOrigin = (() => {
  return isRedirectConfigured ? redirectUrl?.origin ?? "" : "";
})();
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

function fail(
  request: Request,
  status: number,
  code: string,
  error: string,
): Response {
  return json(request, { error, code }, status);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 320 && EMAIL_PATTERN.test(email) ? email : null;
}

function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && APP_ROLES.has(value as AppRole);
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? null;
}

if (!SUPABASE_URL || !PUBLIC_KEY || !SERVICE_KEY || !isRedirectConfigured) {
  console.error("manage-invitations is missing required Supabase environment variables");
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

  if (!SUPABASE_URL || !PUBLIC_KEY || !SERVICE_KEY || !isRedirectConfigured) {
    return fail(request, 500, "server_misconfigured", "Invitation service is not configured.");
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 16_384) {
    return fail(request, 413, "payload_too_large", "Request body is too large.");
  }

  const token = bearerToken(request);
  if (!token) {
    return fail(request, 401, "unauthorized", "A signed-in user is required.");
  }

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
  const caller = userData.user;

  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return fail(request, 400, "invalid_json", "Request body must be valid JSON.");
  }

  if (!body.action || !["invite", "resend", "revoke", "set_role"].includes(body.action)) {
    return fail(request, 400, "invalid_action", "Unknown invitation action.");
  }
  if (!isUuid(body.chronicleId)) {
    return fail(request, 400, "invalid_chronicle", "chronicleId must be a UUID.");
  }

  const { data: callerMembership, error: membershipError } = await adminClient
    .from("memberships")
    .select("id")
    .eq("chronicle_id", body.chronicleId)
    .eq("user_id", caller.id)
    .eq("role", "administrator")
    .eq("status", "active")
    .maybeSingle();

  if (membershipError) {
    console.error("Administrator authorization lookup failed", membershipError);
    return fail(request, 500, "authorization_failed", "Could not verify administrator access.");
  }
  if (!callerMembership) {
    return fail(request, 403, "forbidden", "Chronicle administrator access is required.");
  }

  if (body.action === "invite" || body.action === "resend") {
    const email = normalizeEmail(body.email);
    let role = body.role ?? "player";
    let characterId = body.characterId ?? null;
    if (!email) {
      return fail(request, 400, "invalid_email", "A valid email address is required.");
    }
    if (!isAppRole(role)) {
      return fail(request, 400, "invalid_role", "Unknown membership role.");
    }
    if (body.action === "resend") {
      const { data: pending, error: pendingError } = await adminClient
        .from("chronicle_invitations")
        .select("id, email, role, character_id")
        .eq("chronicle_id", body.chronicleId)
        .eq("status", "pending")
        .eq("email", email)
        .maybeSingle();
      if (pendingError) {
        console.error("Pending invitation lookup failed", pendingError);
        return fail(request, 500, "invitation_lookup_failed", "Could not load the invitation.");
      }
      if (!pending) {
        return fail(request, 404, "invitation_not_found", "No pending invitation matches that email.");
      }
      if (body.role === undefined && isAppRole(pending.role)) {
        role = pending.role;
      }
      characterId = pending.character_id as string | null;
    }

    if ((role === "player" && !isUuid(characterId)) || (role !== "player" && characterId !== null)) {
      return fail(request, 400, "invalid_character", "Player invitations require one character; staff invitations cannot select one.");
    }

    // Commit the administrator-approved invitation before asking Auth to send
    // anything. Auth-user triggers bind this reservation by normalized email,
    // so a later transient RPC failure cannot produce a usable sign-in link
    // without chronicle access.
    const { data: reservedInvitation, error: reservationError } = await adminClient
      .rpc("reserve_chronicle_invitation", {
        p_chronicle_id: body.chronicleId,
        p_actor_id: caller.id,
        p_email: email,
        p_role: role,
        p_character_id: characterId,
      })
      .single();
    if (reservationError || !reservedInvitation) {
      console.error("Invitation reservation failed", reservationError);
      if (reservationError?.code === "23514" || reservationError?.code === "23505") {
        return fail(request, 409, "character_unavailable", "The selected character is no longer available.");
      }
      if (reservationError?.code === "22023") {
        return fail(request, 400, "invalid_invitation", "The invitation details are invalid.");
      }
      return fail(request, 500, "invitation_reservation_failed", "The invitation could not be prepared.");
    }
    if (isAppRole(reservedInvitation.role)) role = reservedInvitation.role;
    characterId = reservedInvitation.character_id as string | null;

    const { data: reservedRecipient, error: recipientError } = await adminClient
      .from("chronicle_invitations")
      .select("invited_user_id")
      .eq("id", reservedInvitation.id)
      .single();
    if (recipientError || !reservedRecipient) {
      console.error("Reserved invitation recipient lookup failed", recipientError);
      return fail(request, 500, "invitation_recipient_failed", "The invitation could not be prepared.");
    }

    // New identities receive an Auth invitation. Existing identities receive a
    // normal magic link; trying to invite an already registered Auth user is
    // rejected by Auth even though the chronicle grant itself is valid.
    let invitedUserId = reservedRecipient.invited_user_id as string | null;
    let inviteError: { message?: string; status?: number } | null = null;
    if (invitedUserId) {
      const publicAuthClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const result = await publicAuthClient.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: INVITE_REDIRECT_URL,
          shouldCreateUser: false,
        },
      });
      inviteError = result.error;
    } else {
      const result = await adminClient.auth.admin.inviteUserByEmail(email, {
        redirectTo: INVITE_REDIRECT_URL,
        data: {
          chronicle_id: body.chronicleId,
          chronicle_role: role,
          character_id: characterId,
          invited_by: caller.id,
        },
      });
      inviteError = result.error;
      invitedUserId = result.data.user?.id ?? null;
    }

    if (inviteError || !invitedUserId) {
      console.error("Supabase Auth invitation failed", inviteError);
      return fail(
        request,
        inviteError?.status === 429 ? 429 : 400,
        "invite_failed",
        body.action === "resend"
          ? "The invitation could not be resent."
          : "The invitation could not be sent.",
      );
    }

    if (reservedInvitation.status === "accepted") {
      return json(request, {
        id: reservedInvitation.id,
        chronicleId: reservedInvitation.chronicle_id,
        email: reservedInvitation.email,
        role: reservedInvitation.role,
        characterId: reservedInvitation.character_id,
        status: reservedInvitation.status,
        lastSentAt: reservedInvitation.last_sent_at,
        createdAt: reservedInvitation.created_at,
      });
    }

    // Usually the Auth-user creation trigger has already bound the durable
    // reservation. This reconciliation also covers existing Auth users and
    // keeps resends idempotent.
    const { data: savedInvitation, error: invitationWriteError } = await adminClient
      .rpc("prepare_chronicle_invitation", {
        p_chronicle_id: body.chronicleId,
        p_actor_id: caller.id,
        p_invited_user_id: invitedUserId,
        p_email: email,
        p_role: role,
        p_character_id: characterId,
      })
      .single();
    if (invitationWriteError || !savedInvitation) {
      // The email is still safe to use: the reservation already exists and the
      // first-sign-in trigger can bind it by email. Return the durable record
      // instead of reporting a misleading failure after delivery.
      console.error("Invitation audit write failed", invitationWriteError);
      return json(request, {
        id: reservedInvitation.id,
        chronicleId: reservedInvitation.chronicle_id,
        email: reservedInvitation.email,
        role: reservedInvitation.role,
        characterId: reservedInvitation.character_id,
        status: reservedInvitation.status,
        lastSentAt: reservedInvitation.last_sent_at,
        createdAt: reservedInvitation.created_at,
      });
    }

    return json(request, {
      id: savedInvitation.id,
      chronicleId: savedInvitation.chronicle_id,
      email: savedInvitation.email,
      role: savedInvitation.role,
      characterId: savedInvitation.character_id,
      status: savedInvitation.status,
      lastSentAt: savedInvitation.last_sent_at,
      createdAt: savedInvitation.created_at,
    });
  }

  if (!isUuid(body.userId)) {
    return fail(request, 400, "invalid_user", "userId must be a UUID.");
  }

  if (body.action === "set_role" && !isAppRole(body.role)) {
    return fail(request, 400, "invalid_role", "A valid role is required.");
  }
  if (body.action === "set_role" && body.characterId !== undefined && body.characterId !== null && !isUuid(body.characterId)) {
    return fail(request, 400, "invalid_character", "characterId must be a UUID when provided.");
  }

  // The database locks the chronicle, rechecks the actor, counts only accepted
  // active administrators, and mutates membership + invitation in one transaction.
  const { error: mutationError } = await adminClient.rpc("manage_chronicle_membership", {
    p_chronicle_id: body.chronicleId,
    p_actor_id: caller.id,
    p_target_user_id: body.userId,
    p_action: body.action,
    p_role: body.action === "set_role" ? body.role : null,
    p_character_id: body.action === "set_role" ? body.characterId ?? null : null,
  });
  if (mutationError) {
    console.error("Atomic membership mutation failed", mutationError);
    const message = mutationError.message.toLowerCase();
    if (mutationError.code === "P0002") {
      return fail(request, 404, "membership_not_found", "Membership was not found.");
    }
    if (mutationError.code === "42501") {
      return fail(request, 403, "forbidden", "Chronicle administrator access is required.");
    }
    if (mutationError.code === "23514" && message.includes("final active administrator")) {
      return fail(request, 409, "last_administrator", "The final active administrator cannot be removed.");
    }
    if (mutationError.code === "23514" && message.includes("own membership")) {
      return fail(request, 409, "self_revoke", "Administrators cannot revoke their own membership.");
    }
    if (mutationError.code === "23514" && message.includes("character")) {
      return fail(request, 409, "character_unavailable", "The selected character is no longer available.");
    }
    if (mutationError.code === "22023" && message.includes("character")) {
      return fail(request, 400, "invalid_character", "Changing to Player requires an available character.");
    }
    return fail(request, 500, "membership_update_failed", "Membership could not be updated.");
  }

  return json(request, {
    ok: true,
    action: body.action,
    userId: body.userId,
    ...(body.action === "set_role" ? { role: body.role } : {}),
  });
});
