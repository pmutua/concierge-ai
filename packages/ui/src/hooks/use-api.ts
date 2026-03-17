import { useEffect, useState, useCallback, useRef } from "react";

type Status = "idle" | "loading" | "success" | "error";

interface UseApiResult<T> {
  data: T | null;
  status: Status;
  error: string | null;
  refetch: () => void;
}

/**
 * Generic data-fetching hook with loading/error states.
 * Replaces the raw useEffect + store.set pattern in every page.
 *
 * @param fetcher Async function that returns data
 * @param deps Dependency array for re-fetching
 */
export function useApi<T>(
  fetcher: (() => Promise<T>) | null,
  deps: unknown[] = [],
): UseApiResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const execute = useCallback(async () => {
    const fn = fetcherRef.current;
    if (!fn) return;

    setStatus("loading");
    setError(null);

    try {
      const result = await fn();
      setData(result);
      setStatus("success");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      setStatus("error");
      console.error("[useApi]", message);
    }
  }, []); // stable ref via fetcherRef

  useEffect(() => {
    if (fetcher) {
      void execute();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, status, error, refetch: execute };
}

/**
 * Convenience: fetch + immediately push to a Zustand store setter.
 */
export function useApiWithStore<T>(
  fetcher: (() => Promise<T>) | null,
  storeSetter: (data: T) => void,
  deps: unknown[] = [],
): { status: Status; error: string | null; refetch: () => void } {
  const { data, status, error, refetch } = useApi(fetcher, deps);

  useEffect(() => {
    if (data !== null) {
      storeSetter(data);
    }
  }, [data, storeSetter]);

  return { status, error, refetch };
}
