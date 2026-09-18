import { useCallback, useEffect, useMemo, useRef, type DependencyList, type Dispatch, type SetStateAction } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { DataError } from "../lib/errors";
import type { PageResult } from "../lib/models";
import { toDataError } from "../lib/errors";
import { queryClient, queryKeys } from "../lib/queryClient";
import { isDemoMode } from "../lib/supabase";
import { subscribeDemo, type DemoTopic } from "../services/demoStore";

export interface ResourceState<T> {
  data: T;
  loading: boolean;
  refreshing: boolean;
  error: DataError | null;
  retry(): Promise<void>;
  setData: Dispatch<SetStateAction<T>>;
  invalidateRelated(): void;
}

export interface AsyncResourceOptions {
  enabled?: boolean;
  parameters?: unknown;
  resourceKey?: string;
  relatedResourceKeys?: readonly string[];
}

const RELATED_RESOURCES: Readonly<Record<string, readonly string[]>> = {
  activity: ["activity"],
  boons: ["boons", "boon-counts", "activity", "shared-search"],
  inventory: ["inventory", "inventory-detail", "activity", "private-search", "shared-search"],
  notes: ["notes", "note-detail", "private-search"],
  quests: ["editor-references", "editor-selected-references", "quests", "quest-detail", "related-quests", "activity", "shared-search", "session-detail"],
  sessions: ["sessions", "related-sessions", "session-detail", "activity", "shared-search", "world"],
  uploads: ["uploads", "activity", "session-detail"],
  world: ["editor-references", "editor-selected-references", "world", "related-npcs", "related-locations", "character-detail", "npc-detail", "location-detail", "rule-detail", "activity", "shared-search"],
};

export function useAsyncResource<T>(
  loader: (signal?: AbortSignal) => Promise<T>,
  initialData: T,
  _dependencies: DependencyList,
  demoTopic?: DemoTopic,
  options: AsyncResourceOptions = {},
): ResourceState<T> {
  const auth = useAuth();
  const chronicle = useChronicleContext();
  const enabled = options.enabled ?? true;
  const userId = auth.user?.id ?? "anonymous";
  const chronicleId = chronicle.activeChronicle?.id ?? "none";
  const membership = chronicle.membership;
  const accessVersion = membership
    ? `${membership.id}:${membership.role}:${membership.status}:${membership.updatedAt}`
    : "none";
  const resourceKey = options.resourceKey ?? demoTopic ?? "activity";
  const serializedParameters = JSON.stringify(options.parameters ?? {});
  const queryKey = useMemo(() => queryKeys.resource(
    userId,
    chronicleId,
    accessVersion,
    resourceKey,
    options.parameters,
  ), [accessVersion, chronicleId, resourceKey, serializedParameters, userId]);
  const initialDataRef = useRef(initialData);

  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => loader(signal),
    enabled,
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[4] === resourceKey && ["sessions", "quests", "notes", "inventory", "boons", "world"].includes(resourceKey) ? previous : undefined,
  }, queryClient);

  const retry = useCallback(async () => {
    await query.refetch({ cancelRefetch: true });
  }, [query.refetch]);

  const setData: Dispatch<SetStateAction<T>> = useCallback((update) => {
    queryClient.setQueryData<T>(queryKey, (current) => {
      const value = current ?? initialDataRef.current;
      return typeof update === "function" ? (update as (previous: T) => T)(value) : update;
    });
  }, [queryKey]);
  const invalidateRelated = useCallback(() => {
    const affected = new Set(options.relatedResourceKeys ?? RELATED_RESOURCES[demoTopic ?? resourceKey] ?? [resourceKey]);
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] === "portal" && query.queryKey[1] === userId &&
        query.queryKey[2] === chronicleId && affected.has(String(query.queryKey[4])),
      refetchType: "active",
    });
  }, [chronicleId, demoTopic, options.relatedResourceKeys, resourceKey, userId]);

  useEffect(() => {
    if (!enabled || !isDemoMode || !demoTopic) return;
    return subscribeDemo(demoTopic, () => {
      void queryClient.invalidateQueries({ queryKey, exact: true });
    });
  }, [demoTopic, enabled, queryClient, queryKey]);

  return {
    data: query.data ?? initialDataRef.current,
    loading: enabled && query.isPending,
    refreshing: enabled && query.isFetching && !query.isPending,
    error: query.error ? toDataError(query.error) : null,
    retry,
    setData,
    invalidateRelated,
  };
}

export interface PagedResourceState<T> extends Omit<ResourceState<PageResult<T>>, "data" | "setData"> {
  data: T[];
  hasMore: boolean;
  setData: Dispatch<SetStateAction<T[]>>;
}

export function usePagedResource<T>(
  loader: (signal?: AbortSignal) => Promise<PageResult<T>>,
  dependencies: DependencyList,
  demoTopic?: DemoTopic,
  options: AsyncResourceOptions = {},
): PagedResourceState<T> {
  const resource = useAsyncResource(loader, { items: [], hasMore: false }, dependencies, demoTopic, options);
  const setData: Dispatch<SetStateAction<T[]>> = useCallback((update) => {
    resource.setData((current) => ({
      ...current,
      items: typeof update === "function" ? (update as (previous: T[]) => T[])(current.items) : update,
    }));
  }, [resource.setData]);
  return { ...resource, data: resource.data.items, hasMore: resource.data.hasMore, setData };
}
