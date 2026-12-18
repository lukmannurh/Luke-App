import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { logger } from "@/lib/utils/logger";

export const WELCOME_CREDITS = 500;

/**
 * Claim the one-time welcome bonus for a device.
 *
 * Round-2 audit: open signup meant every new account minted 500 credits,
 * so alt accounts could fund their own prize pools. The bonus is now
 * granted once per hashed device fingerprint across guest, email, and
 * Google profile creation. A later account on the same device still
 * works, it just starts at 0 welcome credits. The fingerprint is
 * client-supplied and can be spoofed; this closes the cheap path, it is
 * not identity proof. No fingerprint, no bonus: every app entry path
 * sends one, and existing profiles never reach this code.
 */
export async function claimWelcomeCredits(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  deviceFingerprint?: string | null
): Promise<number> {
  if (!deviceFingerprint || deviceFingerprint.length < 16 || deviceFingerprint.length > 128) {
    return 0;
  }
  const deviceHash = createHash("sha256")
    .update("luke-welcome:" + deviceFingerprint)
    .digest("hex");
  const { data: inserted, error } = await admin
    .from("welcome_device_claims")
    .upsert(
      { device_hash: deviceHash, user_id: userId },
      { onConflict: "device_hash", ignoreDuplicates: true }
    )
    .select("user_id");
  if (error) {
    logger.error("[auth] Welcome device claim failed", error, { userId });
    return 0;
  }
  if (inserted && inserted.length > 0) return WELCOME_CREDITS;
  // Device already claimed: grant only if the claim belongs to this same
  // user (profile creation retried after a partial failure).
  const { data: existing } = await admin
    .from("welcome_device_claims")
    .select("user_id")
    .eq("device_hash", deviceHash)
    .maybeSingle();
  return existing?.user_id === userId ? WELCOME_CREDITS : 0;
}

/**
 * Ensure a profile row exists for a verified auth user.
 *
 * Usernames are unique case-insensitively, so a plain upsert with a
 * derived name ("Guest", a Google full name, an email prefix) fails for
 * the second user who shares that name and leaves them with no profile
 * at all. Retry with a deterministic suffix from the user id instead.
 * Existing profiles are never overwritten: balance and claimed username
 * stay untouched, only the avatar is refreshed.
 */
export async function ensureProfile(
  userId: string,
  email: string,
  baseUsername: string,
  avatarUrl: string | null,
  deviceFingerprint?: string | null
): Promise<void> {
  const admin = createAdminClient();

  // Returning user: never touch the balance, and never burn a device
  // claim for an account that already has its profile.
  const { data: existing } = await admin
    .from("users")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (existing) {
    if (avatarUrl) {
      await admin.from("users").update({ avatar_url: avatarUrl }).eq("id", userId);
    }
    return;
  }

  const credits = await claimWelcomeCredits(admin, userId, deviceFingerprint);
  const clean =
    baseUsername.replace(/[^a-zA-Z0-9_ ]/g, "").trim().slice(0, 20) || "User";
  const suffix = userId.replace(/-/g, "").slice(0, 6);
  const candidates = [
    clean,
    `${clean.slice(0, 13)}_${suffix}`,
    `User_${suffix}`,
  ];

  for (const username of candidates) {
    const { data: inserted, error } = await admin
      .from("users")
      .upsert(
        { id: userId, email, username, avatar_url: avatarUrl, credits },
        { onConflict: "id", ignoreDuplicates: true }
      )
      .select("id");

    if (!error) {
      if (inserted && inserted.length > 0 && credits > 0) {
        // Brand-new profile with a granted bonus: log it once.
        const { error: txError } = await admin
          .from("transactions")
          .insert({ user_id: userId, amount: credits, description: "Welcome Bonus" });
        if (txError) {
          logger.error("[auth] Welcome bonus log failed", txError, { userId });
        }
      }
      return;
    }

    // 23505 = username (or email) already taken; try the next candidate.
    // Any other error is not fixable by renaming.
    if (error.code !== "23505") {
      logger.error("[auth] Failed to create user profile", error, { userId });
      return;
    }
  }
  logger.error("[auth] Profile username candidates exhausted", undefined, { userId });
}
