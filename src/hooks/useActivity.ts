import { useCallback } from "react";
import { useChronicleContext } from "../context/ChronicleContext";
import type { ActivityRecord } from "../lib/models";
import { activityService } from "../services/activityService";
import { useAsyncResource } from "./useAsyncResource";

export function useActivity(limit = 30) {
  const { activeChronicle } = useChronicleContext();
  const load = useCallback(() => activeChronicle ? activityService.list(activeChronicle.id, limit) : Promise.resolve([]), [activeChronicle?.id, limit]);
  const resource = useAsyncResource<ActivityRecord[]>(load, [], [load]);
  return { ...resource, activity: resource.data };
}
