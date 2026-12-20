"use client";

/** VAPID public key (safe to expose; the private key stays in app_secrets). */
export const VAPID_PUBLIC_KEY =
  "BEqJovhJXfej-UzZ2-8maejPXI75SRN2EuCMVPxxrOs32UfQilemv7jyHz6TxwoRuqB3Jqx-fLZLE0hxiRBXLKk";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

function applicationServerKey(): Uint8Array {
  const raw = atob(VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * Register this device's push subscription with the server.
 * Works for guests (anonymous sign-in) and signed-in users.
 * Returns false when permission is not granted or the user is not
 * signed in yet; callers may retry on a later visit.
 */
export async function registerPushSubscription(): Promise<boolean> {
  try {
    if (!pushSupported() || Notification.permission !== "granted") return false;
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey() as BufferSource,
      }));
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub),
    });
    return res.ok;
  } catch {
    return false;
  }
}
