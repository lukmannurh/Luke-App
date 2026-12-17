"use client";
/** Lightweight device fingerprint (no library). Stable across incognito
 *  on the same device/browser; only its SHA-256 hash leaves the browser. */
export async function deviceFingerprint(): Promise<string> {
  const parts: string[] = [];
  try {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.textBaseline = "top"; ctx.font = "14px Arial";
      ctx.fillStyle = "#f60"; ctx.fillRect(0, 0, 60, 20);
      ctx.fillStyle = "#069"; ctx.fillText("LukeApp", 2, 2);
      parts.push(c.toDataURL());
    }
  } catch { /* canvas blocked */ }
  const n = navigator as Navigator & { deviceMemory?: number };
  parts.push(
    screen.width + "x" + screen.height, String(screen.colorDepth),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    navigator.language, navigator.platform,
    String(navigator.hardwareConcurrency ?? ""), String(n.deviceMemory ?? ""),
    String(navigator.maxTouchPoints ?? ""),
  );
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
