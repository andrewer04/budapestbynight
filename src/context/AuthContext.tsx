import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Profile } from "../lib/models";
import type { DataError } from "../lib/errors";
import { permissionDenied, toDataError } from "../lib/errors";
import { authService, type AuthIdentity, type OnboardingInput } from "../services/authService";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

export interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  user: AuthIdentity | null;
  profile: Profile | null;
  error: DataError | null;
  signInWithMagicLink(email: string): Promise<void>;
  signOut(): Promise<void>;
  completeOnboarding(input: OnboardingInput, expectedUserId: string): Promise<Profile>;
  retry(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<AuthIdentity | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const generationRef = useRef(0);
  const identityEpochRef = useRef(0);
  const currentUserIdRef = useRef<string | null>(null);
  const blockedSubscriptionRef = useRef<symbol | null>(null);
  const onboardingUserIdRef = useRef<string | null>(null);
  const snapshotRequestsRef = useRef(0);

  const applySnapshot = useCallback((snapshot: Awaited<ReturnType<typeof authService.getSnapshot>>) => {
    const nextUserId = snapshot.user?.id ?? null;
    if (currentUserIdRef.current !== nextUserId) identityEpochRef.current += 1;
    currentUserIdRef.current = nextUserId;
    setSession(snapshot.session);
    setUser(snapshot.user);
    setProfile((current) => {
      if (!snapshot.user) return null;
      if (snapshot.profilePending) return current?.id === snapshot.user.id ? current : null;
      return snapshot.profile?.id === snapshot.user.id ? snapshot.profile : null;
    });
    if (snapshot.profileLoadFailed) {
      setError(toDataError(new Error("The signed-in profile could not be loaded."), "Could not load the signed-in profile."));
      setStatus("error");
    } else {
      setError(null);
      setStatus(snapshot.user ? "authenticated" : "unauthenticated");
    }
  }, []);

  const retry = useCallback(async () => {
    if (blockedSubscriptionRef.current || onboardingUserIdRef.current) return;
    const generation = ++generationRef.current;
    snapshotRequestsRef.current += 1;
    setStatus("loading");
    setError(null);
    try {
      const snapshot = await authService.getSnapshot();
      if (generation === generationRef.current) applySnapshot(snapshot);
    } catch (cause) {
      if (generation === generationRef.current) {
        if (currentUserIdRef.current !== null) identityEpochRef.current += 1;
        currentUserIdRef.current = null;
        setSession(null);
        setUser(null);
        setProfile(null);
        setError(toDataError(cause, "Could not restore the sign-in session."));
        setStatus("error");
      }
    } finally {
      snapshotRequestsRef.current -= 1;
    }
  }, [applySnapshot]);

  useEffect(() => {
    void retry();
    const unsubscribe = authService.subscribe((event, snapshot) => {
      if (blockedSubscriptionRef.current) return;
      // getSession is the authoritative initial read. Supabase can emit an
      // unauthenticated INITIAL_SESSION while a token-hash verification is
      // still in flight; accepting it would invalidate the callback result and
      // render the login form again.
      if (event === "INITIAL_SESSION" && snapshotRequestsRef.current > 0) return;
      generationRef.current += 1;
      if (
        onboardingUserIdRef.current &&
        snapshot.user?.id === onboardingUserIdRef.current &&
        !snapshot.profilePending
      ) return;
      applySnapshot(snapshot);
    });
    return () => {
      generationRef.current += 1;
      unsubscribe();
    };
  }, [applySnapshot, retry]);

  const signInWithMagicLink = useCallback(async (email: string) => {
    await authService.signInWithMagicLink(email);
    await retry();
  }, [retry]);

  const signOut = useCallback(async () => {
    const operation = Symbol("sign-out");
    blockedSubscriptionRef.current = operation;
    generationRef.current += 1;
    onboardingUserIdRef.current = null;
    if (currentUserIdRef.current !== null) identityEpochRef.current += 1;
    currentUserIdRef.current = null;
    setSession(null);
    setUser(null);
    setProfile(null);
    setError(null);
    setStatus("loading");
    try {
      await authService.signOut();
    } catch (cause) {
      if (blockedSubscriptionRef.current === operation) {
        blockedSubscriptionRef.current = null;
        await retry();
      }
      throw cause;
    }
    if (blockedSubscriptionRef.current !== operation) return;
    blockedSubscriptionRef.current = null;
    await retry();
  }, [retry]);

  const completeOnboarding = useCallback(async (input: OnboardingInput, expectedUserId: string) => {
    if (currentUserIdRef.current !== expectedUserId) {
      throw permissionDenied("Your signed-in account changed. Reload before saving your profile.");
    }
    if (onboardingUserIdRef.current) {
      throw permissionDenied("Your profile is already being saved.");
    }
    const identityEpoch = identityEpochRef.current;
    onboardingUserIdRef.current = expectedUserId;
    try {
      const next = await authService.completeOnboarding(input, expectedUserId);
      if (
        identityEpoch !== identityEpochRef.current ||
        currentUserIdRef.current !== expectedUserId ||
        next.id !== expectedUserId
      ) {
        throw permissionDenied("Your signed-in account changed. Reload before saving your profile.");
      }
      setProfile(next);
      return next;
    } finally {
      if (onboardingUserIdRef.current === expectedUserId) onboardingUserIdRef.current = null;
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    status,
    session,
    user,
    profile,
    error,
    signInWithMagicLink,
    signOut,
    completeOnboarding,
    retry,
  }), [completeOnboarding, error, profile, retry, session, signInWithMagicLink, signOut, status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
