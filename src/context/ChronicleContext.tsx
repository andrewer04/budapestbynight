import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Chronicle, Membership } from "../lib/models";
import type { ChronicleRole, PermissionSet } from "../lib/permissions";
import { NO_PERMISSIONS, permissionsFor } from "../lib/permissions";
import type { DataError } from "../lib/errors";
import { toDataError } from "../lib/errors";
import { useAuth } from "./AuthContext";
import { chronicleService, type ChronicleAccess, type ChroniclePatch } from "../services/chronicleService";

export type ChronicleStatus = "idle" | "loading" | "ready" | "no_membership" | "error";

export interface ChronicleContextValue {
  status: ChronicleStatus;
  chronicles: Chronicle[];
  activeChronicle: Chronicle | null;
  membership: Membership | null;
  role: ChronicleRole | null;
  permissions: PermissionSet;
  error: DataError | null;
  setActiveChronicle(chronicleId: string): void;
  updateChronicle(patch: ChroniclePatch, expectedUpdatedAt?: string): Promise<Chronicle>;
  retry(): Promise<void>;
}

const ChronicleContext = createContext<ChronicleContextValue | null>(null);
const MEMBERSHIP_REVALIDATION_INTERVAL_MS = 60_000;

export function ChronicleProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [status, setStatus] = useState<ChronicleStatus>("idle");
  const [accesses, setAccesses] = useState<ChronicleAccess[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const requestEpoch = useRef(0);

  const retry = useCallback(async () => {
    const epoch = ++requestEpoch.current;
    const userId = auth.user?.id;
    if (auth.status !== "authenticated" || !userId) {
      setAccesses([]);
      setActiveId(null);
      setStatus("idle");
      return;
    }
    setStatus((current) => current === "ready" ? current : "loading");
    setError(null);
    try {
      const next = (await chronicleService.listForCurrentUser(userId))
        .filter((access) => access.membership.profileId === userId && access.membership.status === "active");
      if (requestEpoch.current !== epoch) return;
      setAccesses(next);
      if (next.length === 0) {
        setActiveId(null);
        setStatus("no_membership");
        return;
      }
      setActiveId((current) => next.some((access) => access.chronicle.id === current) ? current : next[0]?.chronicle.id ?? null);
      setStatus("ready");
    } catch (cause) {
      if (requestEpoch.current !== epoch) return;
      setError(toDataError(cause, "Could not load chronicle membership."));
      setStatus("error");
    }
  }, [auth.status, auth.user?.id]);

  useEffect(() => {
    void retry();
  }, [retry]);

  useEffect(() => {
    if (auth.status !== "authenticated") return;

    const revalidate = () => void retry();
    const revalidateWhenVisible = () => {
      if (document.visibilityState === "visible") revalidate();
    };
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidateWhenVisible);
    const interval = window.setInterval(revalidateWhenVisible, MEMBERSHIP_REVALIDATION_INTERVAL_MS);
    return () => {
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidateWhenVisible);
      window.clearInterval(interval);
    };
  }, [auth.status, retry]);

  const setActiveChronicle = useCallback((chronicleId: string) => {
    if (!accesses.some((access) => access.chronicle.id === chronicleId)) return;
    setActiveId(chronicleId);
  }, [accesses]);

  const activeAccess = accesses.find((access) => access.chronicle.id === activeId) ?? null;

  const updateChronicle = useCallback(async (patch: ChroniclePatch, expectedUpdatedAt?: string) => {
    if (!activeAccess) throw new Error("Choose a chronicle before editing it.");
    const next = await chronicleService.update(activeAccess.chronicle.id, patch, expectedUpdatedAt ?? activeAccess.chronicle.updatedAt);
    setAccesses((current) => current.map((access) => access.chronicle.id === next.id
      ? { ...access, chronicle: next, membership: { ...access.membership, chronicle: next } }
      : access));
    return next;
  }, [activeAccess]);

  const role = (activeAccess?.membership.role ?? null) as ChronicleRole | null;
  const permissions = useMemo(
    () => role ? permissionsFor(role, activeAccess?.membership.status ?? null) : { ...NO_PERMISSIONS },
    [activeAccess?.membership.status, role],
  );

  const value = useMemo<ChronicleContextValue>(() => ({
    status,
    chronicles: accesses.map((access) => access.chronicle),
    activeChronicle: activeAccess?.chronicle ?? null,
    membership: activeAccess?.membership ?? null,
    role,
    permissions,
    error,
    setActiveChronicle,
    updateChronicle,
    retry,
  }), [accesses, activeAccess, error, permissions, retry, role, setActiveChronicle, status, updateChronicle]);

  return <ChronicleContext.Provider value={value}>{children}</ChronicleContext.Provider>;
}

export function useChronicleContext(): ChronicleContextValue {
  const value = useContext(ChronicleContext);
  if (!value) throw new Error("useChronicleContext must be used inside ChronicleProvider.");
  return value;
}
