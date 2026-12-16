"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Shows a banner while the device is offline; realtime features pause. */
export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
  if (online) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[60] border-b-[3px] border-border bg-destructive px-4 py-2 text-center text-sm font-bold text-destructive-foreground"
    >
      You are offline. Chat and draws will resume when you reconnect.
    </div>
  );
}
