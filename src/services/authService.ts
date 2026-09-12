import type { AuthChangeEvent, EmailOtpType, Session, Subscription, SupabaseClient, User } from "@supabase/supabase-js";
import type { Profile } from "../lib/models";
import type { Database, Tables } from "../lib/database.types";
import { DataError, permissionDenied, toDataError } from "../lib/errors";
import { readSiteOrigin } from "../lib/env";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { optionalText, requireText } from "../lib/validation";
import { DEMO_USER_ID, getDemoState, updateDemoState } from "./demoStore";
import { unwrap } from "./serviceUtils";

export interface AuthIdentity {
  id: string;
  email: string | null;
}

export interface AuthSnapshot {
  session: Session | null;
  user: AuthIdentity | null;
  profile: Profile | null;
  /** True only for the immediate identity phase of an auth event. */
  profilePending?: boolean;
  /** Signals a completed profile lookup failure so the UI can offer retry. */
  profileLoadFailed?: boolean;
}

export interface OnboardingInput {
  displayName: string;
  avatarPath?: string | null;
}

type AuthListener = (event: AuthChangeEvent | "DEMO_AUTH", snapshot: AuthSnapshot) => void;
const CALLBACK_TYPES = new Set<EmailOtpType>(["email", "invite"]);
let callbackVerification: { tokenHash: string; promise: Promise<void> } | null = null;

export const authService = {
  async getSnapshot(): Promise<AuthSnapshot> {
    if (isDemoMode) return demoSnapshot();

    const client = requireSupabase();
    await completeEmailCallback(client);
    const { data, error } = await client.auth.getSession();
    if (error) throw toDataError(error, "Could not restore the sign-in session.");
    const user = data.session?.user ?? null;
    return {
      session: data.session,
      user: mapUser(user),
      profile: user ? await getProfile(user.id) : null,
    };
  },

  subscribe(listener: AuthListener): () => void {
    if (isDemoMode) return () => undefined;

    const client = requireSupabase();
    let active = true;
    let generation = 0;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      const snapshotGeneration = ++generation;
      const user = mapUser(session?.user ?? null);
      // Publish identity synchronously so an older retry/profile read cannot
      // temporarily restore the previous account while this profile loads.
      listener(event, { session, user, profile: null, profilePending: Boolean(user) });
      if (!session?.user) return;
      // Supabase invokes auth-state listeners while it is updating its session
      // storage. Starting a PostgREST request inside that synchronous callback
      // can therefore race the new access token and produce a one-off 401 on a
      // magic-link callback. Defer the profile lookup until that update has
      // completed, while retaining the generation guard below.
      queueMicrotask(() => {
        void emitSnapshot(listener, event, session, () => active && snapshotGeneration === generation);
      });
    });
    return () => {
      active = false;
      generation += 1;
      unsubscribe(data.subscription);
    };
  },

  async signInWithMagicLink(email: string): Promise<void> {
    const normalizedEmail = requireEmail(email);
    if (isDemoMode) {
      updateDemoState("auth", (current) => ({ ...current, signedIn: true }));
      return;
    }

    const client = requireSupabase();
    const { error } = await client.auth.signInWithOtp({
      email: normalizedEmail,
      options: {
        emailRedirectTo: `${readSiteOrigin()}/auth/callback`,
        shouldCreateUser: false,
      },
    });
    if (error) {
      if (["otp_disabled", "signup_disabled", "user_not_found"].includes(error.code ?? "")) {
        throw new DataError({
          code: "validation",
          message: error.message,
          userMessage: "Sign-in is available only to invited accounts. Check your email address or ask an administrator for an invitation.",
          status: error.status,
          retryable: false,
          cause: error,
        });
      }
      throw toDataError(error, "Could not send the sign-in link.");
    }
  },

  async signOut(): Promise<void> {
    discardEmailCallback();
    if (isDemoMode) {
      updateDemoState("auth", (current) => ({ ...current, signedIn: false }));
      return;
    }
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw toDataError(error, "Could not sign out.");
  },

  async completeOnboarding(input: OnboardingInput, expectedUserId: string): Promise<Profile> {
    const displayName = requireText(input.displayName, "Display name", 100);
    const avatarPath = optionalText(input.avatarPath, 500);

    if (isDemoMode) {
      const current = getDemoState();
      if (!current.signedIn || expectedUserId !== DEMO_USER_ID) {
        throw permissionDenied("Your signed-in account changed. Reload before saving your profile.");
      }
      const next = updateDemoState("auth", (current) => ({
        ...current,
        profile: {
          ...current.profile,
          displayName,
          avatarPath,
          onboardingCompleted: true,
          updatedAt: new Date().toISOString(),
        },
      }));
      return next.profile;
    }

    const client = requireSupabase();
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw toDataError(userError, "Could not identify the signed-in player.");
    if (!userData.user || userData.user.id !== expectedUserId) {
      throw permissionDenied("Your signed-in account changed. Reload before saving your profile.");
    }
    const result = await client
      .from("profiles")
      .update({
        display_name: displayName,
        avatar_path: avatarPath,
        onboarding_completed: true,
      })
      .eq("id", expectedUserId)
      .select("*")
      .single();
    return mapProfile(unwrap(result, "Could not save the profile."));
  },
};

async function completeEmailCallback(client: SupabaseClient<Database>): Promise<void> {
  const url = new URL(window.location.href);
  const tokenHash = url.searchParams.get("token_hash");
  const callbackType = url.searchParams.get("type");
  if (!tokenHash) return;

  if (!callbackType || !CALLBACK_TYPES.has(callbackType as EmailOtpType)) {
    removeCallbackParameters(url);
    throw invalidCallbackError("The sign-in link has an unsupported verification type.");
  }

  if (callbackVerification?.tokenHash !== tokenHash) {
    const promise = client.auth.verifyOtp({
      token_hash: tokenHash,
      type: callbackType as EmailOtpType,
    }).then(({ error }) => {
      if (error) throw invalidCallbackError(error.message, error);
    });
    callbackVerification = { tokenHash, promise };
  }

  try {
    await callbackVerification.promise;
    removeCallbackParameters(url);
  } finally {
    if (callbackVerification?.tokenHash === tokenHash) callbackVerification = null;
  }
}

function discardEmailCallback(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("token_hash")) return;
  removeCallbackParameters(url);
}

function removeCallbackParameters(url: URL): void {
  url.searchParams.delete("token_hash");
  url.searchParams.delete("type");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function invalidCallbackError(message: string, cause?: unknown): DataError {
  return new DataError({
    code: "authentication_required",
    message,
    userMessage: "This sign-in link is invalid or expired. Request a new link and use only the newest email.",
    status: 401,
    retryable: false,
    cause,
  });
}

async function getProfile(userId: string): Promise<Profile> {
  const result = await requireSupabase().from("profiles").select("*").eq("id", userId).maybeSingle();
  if (result.error) throw toDataError(result.error, "Could not load the profile.");
  if (!result.data) {
    throw toDataError({ code: "PGRST116", message: "The authenticated player profile does not exist." }, "Could not load the profile.");
  }
  return mapProfile(result.data);
}

async function emitSnapshot(
  listener: AuthListener,
  event: AuthChangeEvent,
  session: Session | null,
  isCurrent: () => boolean,
): Promise<void> {
  try {
    const snapshot = {
      session,
      user: mapUser(session?.user ?? null),
      profile: session?.user ? await getProfile(session.user.id) : null,
    };
    if (isCurrent()) listener(event, snapshot);
  } catch {
    if (isCurrent()) listener(event, {
      session,
      user: mapUser(session?.user ?? null),
      profile: null,
      profileLoadFailed: true,
    });
  }
}

function demoSnapshot(): AuthSnapshot {
  const current = getDemoState();
  if (!current.signedIn) return { session: null, user: null, profile: null };
  return {
    session: null,
    user: { id: DEMO_USER_ID, email: "reka@example.test" },
    profile: current.profile,
  };
}

function mapUser(user: User | null): AuthIdentity | null {
  return user ? { id: user.id, email: user.email ?? null } : null;
}

export function mapProfile(row: Tables<"profiles">): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarPath: row.avatar_path,
    onboardingCompleted: row.onboarding_completed,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function requireEmail(value: string): string {
  const email = requireText(value, "Email", 254).toLocaleLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw toDataError({ code: "23514", message: "Enter a valid email address." });
  }
  return email;
}

function unsubscribe(subscription: Subscription): void {
  void subscription.unsubscribe();
}
