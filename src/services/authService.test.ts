import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Tables } from "../lib/database.types";

const supabaseMock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));

vi.mock("../lib/supabase", () => ({
  isDemoMode: false,
  requireSupabase: supabaseMock.requireSupabase,
}));

import { authService, type AuthSnapshot } from "./authService";

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => { resolve = next; });
  return { promise, resolve };
}

function session(userId: string): Session {
  return { user: { id: userId, email: `${userId}@example.test` } } as Session;
}

function profileRow(id: string, completed = false): Tables<"profiles"> {
  return {
    id,
    display_name: `Player ${id}`,
    avatar_path: null,
    onboarding_completed: completed,
    created_at: "2026-08-25T00:00:00.000Z",
    updated_at: "2026-08-25T00:00:00.000Z",
  };
}

function authSubscriptionClient(profileLoads: Map<string, Deferred<{ data: Tables<"profiles"> | null; error: null }>>) {
  let authListener: ((event: AuthChangeEvent, session: Session | null) => void) | undefined;
  const unsubscribe = vi.fn();
  const from = vi.fn(() => {
    let selectedId = "";
    const query = {
      select: vi.fn(),
      eq: vi.fn((_column: string, id: string) => {
        selectedId = id;
        return query;
      }),
      maybeSingle: vi.fn(() => profileLoads.get(selectedId)!.promise),
    };
    query.select.mockReturnValue(query);
    return query;
  });
  const client = {
    auth: {
      onAuthStateChange: vi.fn((listener: typeof authListener) => {
        authListener = listener;
        return { data: { subscription: { unsubscribe } } };
      }),
    },
    from,
  };
  return { client, emit: (event: AuthChangeEvent, value: Session | null) => authListener?.(event, value), unsubscribe, from };
}

describe("authService production hardening", () => {
  it.each(["otp_disabled", "signup_disabled", "user_not_found"])("explains invite-only login for %s", async (code) => {
    vi.stubEnv("VITE_SITE_URL", "http://127.0.0.1:5173");
    supabaseMock.requireSupabase.mockReturnValue({ auth: {
      signInWithOtp: vi.fn().mockResolvedValue({ error: { code, status: 422, message: "Signups not allowed for otp" } }),
    } });
    await expect(authService.signInWithMagicLink("uninvited@example.test")).rejects.toThrow(
      "Sign-in is available only to invited accounts. Check your email address or ask an administrator for an invitation.",
    );
  });

  beforeEach(() => supabaseMock.requireSupabase.mockReset());
  afterEach(() => {
    vi.unstubAllEnvs();
    window.history.replaceState(null, "", "/");
  });

  it("verifies a token-hash callback before restoring the session", async () => {
    window.history.replaceState(null, "", "/auth/callback?token_hash=invite-token&type=invite");
    const verifyOtp = vi.fn().mockResolvedValue({ error: null });
    const getSession = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
    supabaseMock.requireSupabase.mockReturnValue({ auth: { verifyOtp, getSession } });

    await expect(authService.getSnapshot()).resolves.toEqual({
      session: null,
      user: null,
      profile: null,
    });

    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "invite-token", type: "invite" });
    expect(getSession).toHaveBeenCalledOnce();
    expect(window.location.href).toBe("http://localhost:3000/auth/callback");
  });

  it("rejects unsupported callback types without contacting Auth", async () => {
    window.history.replaceState(null, "", "/auth/callback?token_hash=bad-token&type=recovery");
    const verifyOtp = vi.fn();
    supabaseMock.requireSupabase.mockReturnValue({ auth: { verifyOtp } });

    await expect(authService.getSnapshot()).rejects.toMatchObject({
      code: "authentication_required",
      retryable: false,
    });
    expect(verifyOtp).not.toHaveBeenCalled();
    expect(window.location.href).toBe("http://localhost:3000/auth/callback");
  });

  it("drops an older async auth snapshot after an account switch", async () => {
    const first = deferred<{ data: Tables<"profiles"> | null; error: null }>();
    const second = deferred<{ data: Tables<"profiles"> | null; error: null }>();
    const subscription = authSubscriptionClient(new Map([["user-a", first], ["user-b", second]]));
    supabaseMock.requireSupabase.mockReturnValue(subscription.client);
    const listener = vi.fn<(event: AuthChangeEvent | "DEMO_AUTH", snapshot: AuthSnapshot) => void>();
    authService.subscribe(listener);

    subscription.emit("SIGNED_IN", session("user-a"));
    subscription.emit("SIGNED_IN", session("user-b"));
    expect(listener).toHaveBeenNthCalledWith(1, "SIGNED_IN", expect.objectContaining({
      user: expect.objectContaining({ id: "user-a" }),
      profilePending: true,
    }));
    expect(listener).toHaveBeenNthCalledWith(2, "SIGNED_IN", expect.objectContaining({
      user: expect.objectContaining({ id: "user-b" }),
      profilePending: true,
    }));
    second.resolve({ data: profileRow("user-b"), error: null });
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(3));
    first.resolve({ data: profileRow("user-a"), error: null });
    await Promise.resolve();
    await Promise.resolve();

    expect(listener).toHaveBeenCalledTimes(3);
    expect(listener.mock.calls[2]?.[1].user?.id).toBe("user-b");
    expect(listener.mock.calls[2]?.[1].profile?.id).toBe("user-b");
  });

  it("waits until the auth-state callback returns before querying the profile", async () => {
    const profileLoad = deferred<{ data: Tables<"profiles"> | null; error: null }>();
    const subscription = authSubscriptionClient(new Map([["user-a", profileLoad]]));
    supabaseMock.requireSupabase.mockReturnValue(subscription.client);
    const listener = vi.fn<(event: AuthChangeEvent | "DEMO_AUTH", snapshot: AuthSnapshot) => void>();
    authService.subscribe(listener);

    subscription.emit("SIGNED_IN", session("user-a"));

    expect(listener).toHaveBeenCalledOnce();
    expect(subscription.from).not.toHaveBeenCalled();

    await Promise.resolve();
    expect(subscription.from).toHaveBeenCalledWith("profiles");

    profileLoad.resolve({ data: profileRow("user-a"), error: null });
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(2));
  });

  it("treats a missing authenticated profile row as a recoverable auth error", async () => {
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    supabaseMock.requireSupabase.mockReturnValue({
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: session("user-a") }, error: null }) },
      from: vi.fn().mockReturnValue(query),
    });

    await expect(authService.getSnapshot()).rejects.toMatchObject({
      code: "not_found",
      status: 404,
    });
  });

  it("does not emit a deferred signed-in profile after sign-out", async () => {
    const first = deferred<{ data: Tables<"profiles"> | null; error: null }>();
    const subscription = authSubscriptionClient(new Map([["user-a", first]]));
    supabaseMock.requireSupabase.mockReturnValue(subscription.client);
    const listener = vi.fn<(event: AuthChangeEvent | "DEMO_AUTH", snapshot: AuthSnapshot) => void>();
    authService.subscribe(listener);

    subscription.emit("SIGNED_IN", session("user-a"));
    subscription.emit("SIGNED_OUT", null);
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(2));
    first.resolve({ data: profileRow("user-a"), error: null });
    await Promise.resolve();
    await Promise.resolve();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledWith("SIGNED_OUT", {
      session: null,
      user: null,
      profile: null,
      profilePending: false,
    });
  });

  it("uses only the configured exact origin for the magic-link callback", async () => {
    vi.stubEnv("VITE_SITE_URL", "https://chronicle.example/");
    const signInWithOtp = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.requireSupabase.mockReturnValue({ auth: { signInWithOtp } });

    await (authService.signInWithMagicLink as unknown as (...arguments_: unknown[]) => Promise<void>)(
      " Player@Example.Test ",
      { redirectTo: "https://attacker.example/callback" },
    );

    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "player@example.test",
      options: {
        emailRedirectTo: "https://chronicle.example/auth/callback",
        shouldCreateUser: false,
      },
    });
  });

  it("rejects onboarding when getUser no longer matches the submitting user", async () => {
    const from = vi.fn();
    supabaseMock.requireSupabase.mockReturnValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-b" } }, error: null }) },
      from,
    });

    await expect(authService.completeOnboarding({ displayName: "A" }, "user-a"))
      .rejects.toMatchObject({ code: "permission_denied" });
    expect(from).not.toHaveBeenCalled();
  });

  it("updates only the expected authenticated profile during onboarding", async () => {
    const row = profileRow("user-a", true);
    const query = {
      update: vi.fn(),
      eq: vi.fn(),
      select: vi.fn(),
      single: vi.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    const from = vi.fn().mockReturnValue(query);
    supabaseMock.requireSupabase.mockReturnValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-a" } }, error: null }) },
      from,
    });

    const profile = await authService.completeOnboarding({ displayName: "  Alice  " }, "user-a");

    expect(from).toHaveBeenCalledWith("profiles");
    expect(query.eq).toHaveBeenCalledWith("id", "user-a");
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ display_name: "Alice" }));
    expect(profile.id).toBe("user-a");
  });
});
