"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Module-level client cache shared across tab navigations.
 * Tab data is fetched browser -> Supabase (Singapore) directly, bypassing
 * the Vercel US function. Cached data renders instantly on revisit while a
 * background refresh runs (stale-while-revalidate).
 */
const store = new Map<string, { data: unknown; at: number }>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

export function cacheGet<T>(key: string): T | undefined {
  return store.get(key)?.data as T | undefined;
}

export function cacheSet<T>(key: string, data: T) {
  store.set(key, { data, at: Date.now() });
  notify(key);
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

  // External cache writes (e.g. username claim) update every mounted
  // consumer instantly instead of waiting for the TTL refresh.
  useEffect(() => {
    const fn = () => setState({ key, data: cacheGet<T>(key) });
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(fn);
    return () => { listeners.get(key)?.delete(fn); };
  }, [key]);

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
