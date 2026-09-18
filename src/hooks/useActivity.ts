import { useCallback } from "react";
import { useChronicleContext } from "../context/ChronicleContext";
import type { ActivityRecord } from "../lib/models";
import { activityService } from "../services/activityService";
import { useAsyncResource } from "./useAsyncResource";

export function useActivity(limit = 30, enabled = true) {
  const { activeChronicle } = useChronicleContext();
  const load = useCallback((signal?: AbortSignal) => activeChronicle ? activityService.list(activeChronicle.id, limit, signal) : Promise.resolve([]), [activeChronicle?.id, limit]);
  const resource = useAsyncResource<ActivityRecord[]>(load, [], [load], undefined, {
    enabled,
    resourceKey: "activity",
    parameters: { limit },
  });
  return { ...resource, activity: resource.data };
}
