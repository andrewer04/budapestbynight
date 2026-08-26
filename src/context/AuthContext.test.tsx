import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "../lib/models";
import type { AuthSnapshot, OnboardingInput } from "../services/authService";

const serviceMocks = vi.hoisted(() => ({
  getSnapshot: vi.fn(),
  subscribe: vi.fn(),
  signInWithMagicLink: vi.fn(),
  signOut: vi.fn(),
  completeOnboarding: vi.fn(),
}));

vi.mock("../services/authService", () => ({ authService: serviceMocks }));

import { AuthProvider, useAuth } from "./AuthContext";

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(reason: unknown): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((next, fail) => {
    resolve = next;
    reject = fail;
  });
  return { promise, reject, resolve };
}

function profile(id: string, onboardingCompleted = false): Profile {
  return {
    id,
    displayName: `Player ${id}`,
    characterName: `Character ${id}`,
    avatarPath: null,
    onboardingCompleted,
    createdAt: "2026-08-25T00:00:00.000Z",
    updatedAt: "2026-08-25T00:00:00.000Z",
  };
}

function snapshot(id: string | null, onboardingCompleted = false): AuthSnapshot {
  return id
    ? { session: null, user: { id, email: `${id}@example.test` }, profile: profile(id, onboardingCompleted) }
    : { session: null, user: null, profile: null };
}

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("AuthProvider snapshot ordering", () => {
  let authListener: ((event: "INITIAL_SESSION" | "SIGNED_IN" | "SIGNED_OUT", value: AuthSnapshot) => void) | undefined;

  beforeEach(() => {
    for (const mock of Object.values(serviceMocks)) mock.mockReset();
    serviceMocks.subscribe.mockImplementation((listener) => {
      authListener = listener;
      return vi.fn();
    });
    serviceMocks.signInWithMagicLink.mockResolvedValue(undefined);
    serviceMocks.signOut.mockResolvedValue(undefined);
  });

  it("does not let a deferred retry overwrite a newer account snapshot", async () => {
    const oldRetry = deferred<AuthSnapshot>();
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-a")).mockReturnValueOnce(oldRetry.promise);
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));

    let retryPromise!: Promise<void>;
    act(() => { retryPromise = rendered.result.current.retry(); });
    await waitFor(() => expect(rendered.result.current.status).toBe("loading"));
    act(() => authListener?.("SIGNED_IN", snapshot("user-b")));
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-b"));
    await act(async () => {
      oldRetry.resolve(snapshot("user-a"));
      await retryPromise;
    });

    expect(rendered.result.current.user?.id).toBe("user-b");
    expect(rendered.result.current.profile?.id).toBe("user-b");
  });

  it("does not let INITIAL_SESSION hide an in-flight callback failure", async () => {
    const initialSnapshot = deferred<AuthSnapshot>();
    serviceMocks.getSnapshot.mockReturnValueOnce(initialSnapshot.promise);
    const rendered = renderHook(() => useAuth(), { wrapper });

    act(() => authListener?.("INITIAL_SESSION", snapshot(null)));
    expect(rendered.result.current.status).toBe("loading");

    await act(async () => {
      initialSnapshot.reject(new Error("The callback token is invalid."));
      try { await initialSnapshot.promise; } catch { /* observed through provider state */ }
    });

    await waitFor(() => expect(rendered.result.current.status).toBe("error"));
    expect(rendered.result.current.error).toMatchObject({ code: "unknown" });
  });

  it("invalidates an older retry as soon as a new account event starts", async () => {
    const oldRetry = deferred<AuthSnapshot>();
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-a")).mockReturnValueOnce(oldRetry.promise);
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));

    let retryPromise!: Promise<void>;
    act(() => { retryPromise = rendered.result.current.retry(); });
    act(() => authListener?.("SIGNED_IN", {
      session: null,
      user: { id: "user-b", email: "user-b@example.test" },
      profile: null,
      profilePending: true,
    }));
    expect(rendered.result.current.user?.id).toBe("user-b");
    expect(rendered.result.current.profile).toBeNull();

    await act(async () => {
      oldRetry.resolve(snapshot("user-a"));
      await retryPromise;
    });

    expect(rendered.result.current.user?.id).toBe("user-b");
    expect(rendered.result.current.profile).toBeNull();
  });

  it("clears identity immediately and ignores stale subscription data while signing out", async () => {
    const signOutRequest = deferred<void>();
    serviceMocks.signOut.mockReturnValue(signOutRequest.promise);
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-a")).mockResolvedValueOnce(snapshot(null));
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));

    let signOutPromise!: Promise<void>;
    act(() => { signOutPromise = rendered.result.current.signOut(); });
    expect(rendered.result.current.user).toBeNull();
    expect(rendered.result.current.profile).toBeNull();
    act(() => authListener?.("SIGNED_IN", snapshot("user-a")));
    expect(rendered.result.current.user).toBeNull();
    await act(async () => {
      signOutRequest.resolve();
      await signOutPromise;
    });

    expect(rendered.result.current.status).toBe("unauthenticated");
    expect(rendered.result.current.user).toBeNull();
  });

  it("does not apply a deferred onboarding result after an account switch", async () => {
    const onboarding = deferred<Profile>();
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-a"));
    serviceMocks.completeOnboarding.mockReturnValue(onboarding.promise);
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));

    let onboardingPromise!: Promise<Profile>;
    act(() => {
      onboardingPromise = rendered.result.current.completeOnboarding(
        { displayName: "Alice", characterName: "Nyx" },
        "user-a",
      );
    });
    act(() => authListener?.("SIGNED_IN", snapshot("user-b")));
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-b"));
    let onboardingError: unknown;
    await act(async () => {
      onboarding.resolve(profile("user-a", true));
      try { await onboardingPromise; } catch (error) { onboardingError = error; }
    });

    expect(onboardingError).toMatchObject({ code: "permission_denied" });
    expect(rendered.result.current.profile?.id).toBe("user-b");
    expect(rendered.result.current.profile?.onboardingCompleted).toBe(false);
  });

  it("allows onboarding to finish across a same-user token refresh", async () => {
    const onboarding = deferred<Profile>();
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-a"));
    serviceMocks.completeOnboarding.mockReturnValue(onboarding.promise);
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));

    let onboardingPromise!: Promise<Profile>;
    act(() => {
      onboardingPromise = rendered.result.current.completeOnboarding(
        { displayName: "Alice", characterName: "Nyx" },
        "user-a",
      );
    });
    act(() => authListener?.("SIGNED_IN", {
      session: null,
      user: { id: "user-a", email: "user-a@example.test" },
      profile: null,
      profilePending: true,
    }));
    act(() => authListener?.("SIGNED_IN", snapshot("user-a")));

    await act(async () => {
      onboarding.resolve(profile("user-a", true));
      await onboardingPromise;
    });

    expect(rendered.result.current.user?.id).toBe("user-a");
    expect(rendered.result.current.profile?.onboardingCompleted).toBe(true);
  });

  it("rejects an onboarding submit already bound to another identity", async () => {
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-b"));
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-b"));
    const input: OnboardingInput = { displayName: "Alice", characterName: "Nyx" };

    await expect(rendered.result.current.completeOnboarding(input, "user-a"))
      .rejects.toMatchObject({ code: "permission_denied" });
    expect(serviceMocks.completeOnboarding).not.toHaveBeenCalled();
  });

  it("drops a profile whose owner does not match the authenticated identity", async () => {
    serviceMocks.getSnapshot.mockResolvedValueOnce({
      session: null,
      user: { id: "user-b", email: "user-b@example.test" },
      profile: profile("user-a"),
    });
    const rendered = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(rendered.result.current.status).toBe("authenticated"));
    expect(rendered.result.current.user?.id).toBe("user-b");
    expect(rendered.result.current.profile).toBeNull();
  });

  it("surfaces a subscription profile-load failure as a retryable auth error", async () => {
    serviceMocks.getSnapshot.mockResolvedValueOnce(snapshot("user-a"));
    const rendered = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));

    act(() => authListener?.("SIGNED_IN", {
      session: null,
      user: { id: "user-a", email: "user-a@example.test" },
      profile: null,
      profileLoadFailed: true,
    }));

    expect(rendered.result.current.status).toBe("error");
    expect(rendered.result.current.error).toMatchObject({ code: "unknown", retryable: true });
    expect(rendered.result.current.profile).toBeNull();
  });
});
