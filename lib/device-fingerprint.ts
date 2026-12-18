"use client";
/**
 * Device fingerprint v2 (no library). Only SHA-256 hashes leave the browser.
 *
 * Returns `v2.<exact>.<model>.<legacy>`:
 * - exact: signals chosen to stay stable on the same phone across browsers
 *   and incognito (no platform string, no user agent — those differ per
 *   browser). Used to BLOCK a second entry / second welcome bonus.
 * - model: coarse hardware signals only. Identical phone models share it,
 *   so it is only ever a host-visible flag, never a block.
 * - legacy: the exact v1 algorithm, so device claims, host hashes and
 *   participant rows recorded before v2 still match the same device.
 */
async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function canvasSignal(): string {
  try {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");
    if (!ctx) return "";
    ctx.textBaseline = "top"; ctx.font = "14px Arial";
    ctx.fillStyle = "#f60"; ctx.fillRect(0, 0, 60, 20);
    ctx.fillStyle = "#069"; ctx.fillText("LukeApp", 2, 2);
    return c.toDataURL();
  } catch { return ""; /* canvas blocked */ }
}

function webglSignal(): string {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl") || c.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) : "";
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    // Normalize browser-specific wrappers, e.g. "ANGLE (Qualcomm, Adreno…)".
    return (vendor + " " + renderer).toLowerCase().replace(/angle|\(|\)|,|direct3d.*|opengl.*|metal.*/g, " ").replace(/\s+/g, " ").trim();
  } catch { return ""; }
}

export async function deviceFingerprint(): Promise<string> {
  const n = navigator as Navigator & { deviceMemory?: number };
  const canvas = canvasSignal();
  const webgl = webglSignal();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lang = (navigator.language || "").toLowerCase().split("-")[0];
  const cores = String(navigator.hardwareConcurrency ?? "");
  const memory = String(n.deviceMemory ?? "");
  const touch = String(navigator.maxTouchPoints ?? "");
  // Orientation-proof screen size: rotating the phone must not mint a
  // "new device".
  const hi = Math.max(screen.width, screen.height);
  const lo = Math.min(screen.width, screen.height);
  const dpr = String(Math.round((window.devicePixelRatio || 1) * 100) / 100);

  const exactParts = [
    canvas, webgl, `${hi}x${lo}`, dpr, String(screen.colorDepth),
    tz, lang, cores, memory, touch,
  ];
  const modelParts = [webgl, `${hi}x${lo}`, dpr, cores, memory, touch, tz];
  // v1 algorithm verbatim (order and values) for backward compatibility.
  const legacyParts = [
    ...(canvas ? [canvas] : []),
    screen.width + "x" + screen.height, String(screen.colorDepth),
    tz, navigator.language, navigator.platform, cores, memory, touch,
  ];

  const [exact, model, legacy] = await Promise.all([
    sha256(exactParts.join("|")),
    sha256(modelParts.join("|")),
    sha256(legacyParts.join("|")),
  ]);
  return `v2.${exact}.${model}.${legacy}`;
}
