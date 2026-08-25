import { useCallback, useEffect, useState, type DependencyList, type Dispatch, type SetStateAction } from "react";
import type { DataError } from "../lib/errors";
import { toDataError } from "../lib/errors";
import { isDemoMode } from "../lib/supabase";
import { subscribeDemo, type DemoTopic } from "../services/demoStore";

export interface ResourceState<T> {
  data: T;
  loading: boolean;
  error: DataError | null;
  retry(): Promise<void>;
  setData: Dispatch<SetStateAction<T>>;
}

export function useAsyncResource<T>(
  loader: () => Promise<T>,
  initialData: T,
  dependencies: DependencyList,
  demoTopic?: DemoTopic,
): ResourceState<T> {
  const [data, setData] = useState<T>(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<DataError | null>(null);

  const retry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await loader());
    } catch (cause) {
      setError(toDataError(cause));
    } finally {
      setLoading(false);
    }
  }, [loader]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void loader().then(
      (next) => { if (active) { setData(next); setLoading(false); } },
      (cause) => { if (active) { setError(toDataError(cause)); setLoading(false); } },
    );
    return () => { active = false; };
    // The caller supplies primitive resource dependencies intentionally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  useEffect(() => {
    if (!isDemoMode || !demoTopic) return;
    const pending = new Set<number>();
    const unsubscribe = subscribeDemo(demoTopic, () => {
      // Mutating hooks update optimistically. Reconcile with the authoritative
      // in-memory adapter after that update, without flashing a global loader.
      const timer = window.setTimeout(() => {
        pending.delete(timer);
        void loader().then(setData, (cause) => setError(toDataError(cause)));
      }, 0);
      pending.add(timer);
    });
    return () => {
      unsubscribe();
      for (const timer of pending) window.clearTimeout(timer);
    };
  }, [demoTopic, loader]);

  return { data, loading, error, retry, setData };
}
