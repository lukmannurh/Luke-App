"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Module-level client cache shared across tab navigations.
 * Tab data is fetched browser -> Supabase (Singapore) directly, bypassing
 * the Vercel US function. Cached data renders instantly on revisit while a
 * background refresh runs (stale-while-revalidate).
 */
const store = new Map<string, { data: unknown; at: number }>();

export function cacheGet<T>(key: string): T | undefined {
  return store.get(key)?.data as T | undefined;
}

export function cacheSet<T>(key: string, data: T) {
  store.set(key, { data, at: Date.now() });
}

export function cacheClear(prefix?: string) {
  if (!prefix) return store.clear();
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}

export function useCachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 15_000
): { data: T | undefined; loading: boolean; error: boolean } {
  const [state, setState] = useState<{ key: string; data: T | undefined }>(() => ({
    key,
    data: cacheGet<T>(key),
  }));
  const [error, setError] = useState(false);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  // Key changed (e.g. pagination): show that key's cache immediately.
  const data = state.key === key ? state.data : cacheGet<T>(key);

  useEffect(() => {
    const cached = store.get(key);
    if (cached && Date.now() - cached.at < ttlMs) return;
    let alive = true;
    fetcherRef
      .current()
      .then((fresh) => {
        cacheSet(key, fresh);
        if (alive) {
          setState({ key, data: fresh });
          setError(false);
        }
      })
      .catch(() => {
        if (alive && !store.has(key)) setError(true);
      });
    return () => {
      alive = false;
    };
  }, [key, ttlMs]);

  return { data, loading: data === undefined && !error, error };
}
