import { useCallback } from "react";
import { useChronicleContext } from "../context/ChronicleContext";
import { boonService, type BoonCounts } from "../services/boonService";
import { useAsyncResource } from "./useAsyncResource";

const EMPTY_COUNTS: BoonCounts = { owedBySubject: 0, owedToSubject: 0 };

export function useBoonCounts(subjectId: string | undefined, enabled: boolean) {
  const { activeChronicle } = useChronicleContext();
  const chronicleId = activeChronicle?.id;
  const load = useCallback((signal?: AbortSignal) => chronicleId && subjectId
    ? boonService.countOpenForSubject(chronicleId, subjectId, signal)
    : Promise.resolve(EMPTY_COUNTS), [chronicleId, subjectId]);
  const resource = useAsyncResource(load, EMPTY_COUNTS, [load], "boons", {
    enabled: enabled && Boolean(chronicleId && subjectId),
    resourceKey: "boon-counts",
    parameters: { subjectId },
  });
  return { ...resource, counts: resource.data };
}
