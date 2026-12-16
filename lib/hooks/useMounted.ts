"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** True after hydration, without setState-in-effect. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
