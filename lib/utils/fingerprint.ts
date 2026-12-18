import { createHash } from "crypto";

/**
 * Server side of the device fingerprint (see lib/device-fingerprint.ts).
 *
 * v2 clients send `v2.<exact>.<model>.<legacy>` (each a SHA-256 hex).
 * Older clients send one bare hash; it is treated as exact == legacy so
 * rows recorded before v2 keep matching.
 *
 * Hash domains stay compatible with pre-v2 storage:
 * - participants.device_hash / rooms.host_device_hash = sha256("luke:" + fp)
 * - welcome_device_claims.device_hash = sha256("luke-welcome:" + fp)
 * For v2, `deviceHash`/`welcomeHash` use the exact part, while
 * `legacyDeviceHash`/`legacyWelcomeHash` reproduce the pre-v2 value.
 */
export interface FingerprintHashes {
  /** sha256("luke:" + exact) — stored on participants / rooms. */
  deviceHash: string;
  /** sha256("luke:" + legacy) — matches pre-v2 participant/host rows. */
  legacyDeviceHash: string;
  /** sha256("luke-model:" + model) — flag only, never a block. */
  modelHash: string | null;
  /** sha256("luke-welcome:" + exact) — welcome claim key. */
  welcomeHash: string;
  /** sha256("luke-welcome:" + legacy) — matches pre-v2 welcome claims. */
  legacyWelcomeHash: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

export function parseFingerprint(raw?: string | null): FingerprintHashes | null {
  if (!raw || raw.length < 16 || raw.length > 220) return null;
  let exact = raw, model: string | null = null, legacy = raw;
  if (raw.startsWith("v2.")) {
    const parts = raw.split(".");
    if (parts.length !== 4 || !parts.slice(1).every((p) => HEX64.test(p))) return null;
    [, exact, model, legacy] = parts;
  } else if (!HEX64.test(raw)) {
    return null;
  }
  return {
    deviceHash: sha("luke:" + exact),
    legacyDeviceHash: sha("luke:" + legacy),
    modelHash: model ? sha("luke-model:" + model) : null,
    welcomeHash: sha("luke-welcome:" + exact),
    legacyWelcomeHash: sha("luke-welcome:" + legacy),
  };
}
