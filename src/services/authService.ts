import type { AuthChangeEvent, Session, Subscription, User } from "@supabase/supabase-js";
import type { Profile } from "../lib/models";
import type { Tables } from "../lib/database.types";
import { permissionDenied, toDataError } from "../lib/errors";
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
  characterName: string;
  avatarPath?: string | null;
}

type AuthListener = (event: AuthChangeEvent | "DEMO_AUTH", snapshot: AuthSnapshot) => void;

export const authService = {
  async getSnapshot(): Promise<AuthSnapshot> {
    if (isDemoMode) return demoSnapshot();

    const client = requireSupabase();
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
    if (error) throw toDataError(error, "Could not send the sign-in link.");
  },

  async signOut(): Promise<void> {
    if (isDemoMode) {
      updateDemoState("auth", (current) => ({ ...current, signedIn: false }));
      return;
    }
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw toDataError(error, "Could not sign out.");
  },

  async completeOnboarding(input: OnboardingInput, expectedUserId: string): Promise<Profile> {
    const displayName = requireText(input.displayName, "Display name", 100);
    const characterName = requireText(input.characterName, "Character name", 100);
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
          characterName,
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
        character_name: characterName,
        avatar_path: avatarPath,
        onboarding_completed: true,
      })
      .eq("id", expectedUserId)
      .select("*")
      .single();
    return mapProfile(unwrap(result, "Could not save the profile."));
  },
};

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
    characterName: row.character_name,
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
