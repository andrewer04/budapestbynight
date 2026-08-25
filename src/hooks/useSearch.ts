import { useCallback, useRef, useState } from "react";
import { useChronicleContext } from "../context/ChronicleContext";
import type { DataError } from "../lib/errors";
import { toDataError } from "../lib/errors";
import type { SearchResult } from "../lib/models";
import { searchService, type SearchScope } from "../services/searchService";

export function useSearch(scope: SearchScope) {
  const { activeChronicle } = useChronicleContext();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<DataError | null>(null);
  const requestId = useRef(0);

  const search = useCallback(async (query: string): Promise<SearchResult[]> => {
    if (!activeChronicle) return [];
    const currentRequest = ++requestId.current;
    if (!query.trim()) { setResults([]); setError(null); return []; }
    setLoading(true); setError(null);
    try {
      const next = await searchService[scope](activeChronicle.id, query);
      if (currentRequest === requestId.current) setResults(next);
      return next;
    } catch (cause) {
      const nextError = toDataError(cause, "Search failed.");
      if (currentRequest === requestId.current) setError(nextError);
      throw nextError;
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [activeChronicle?.id, scope]);

  const clear = useCallback(() => { requestId.current += 1; setResults([]); setError(null); setLoading(false); }, []);
  return { results, data: results, loading, error, search, clear };
}

export function useSharedSearch() { return useSearch("shared"); }
export function usePrivateSearch() { return useSearch("private"); }
