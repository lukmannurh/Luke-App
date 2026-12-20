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

const PERSIST_PREFIXES = ["chat-messages", "rooms-list", "history-"];
function persistable(key: string) {
  return PERSIST_PREFIXES.some((p) => key.startsWith(p));
}

export function cacheGet<T>(key: string): T | undefined {
  const hit = store.get(key);
  if (hit) return hit.data as T;
  // Restore last session's list data so a reload paints content instead
  // of a long skeleton; at=0 forces a background revalidate.
  if (typeof window !== "undefined" && persistable(key)) {
    try {
      const raw = window.sessionStorage.getItem(`luke-cache:${key}`);
      if (raw) {
        const data = JSON.parse(raw) as T;
        store.set(key, { data, at: 0 });
        return data;
      }
    } catch { /* storage unavailable */ }
  }
  return undefined;
}

export function cacheSet<T>(key: string, data: T) {
  store.set(key, { data, at: Date.now() });
  if (typeof window !== "undefined" && persistable(key)) {
    try {
      const raw = JSON.stringify(data);
      if (raw.length < 200_000) window.sessionStorage.setItem(`luke-cache:${key}`, raw);
    } catch { /* storage unavailable */ }
  }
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
