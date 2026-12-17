import { createAdminClient } from "@/lib/supabase/server";
import { logger } from "@/lib/utils/logger";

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
  avatarUrl: string | null
): Promise<void> {
  const admin = createAdminClient();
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
        { id: userId, email, username, avatar_url: avatarUrl, credits: 500 },
        { onConflict: "id", ignoreDuplicates: true }
      )
      .select("id");

    if (!error) {
      if (inserted && inserted.length > 0) {
        // Brand-new profile: log the welcome bonus once.
        const { error: txError } = await admin
          .from("transactions")
          .insert({ user_id: userId, amount: 500, description: "Welcome Bonus" });
        if (txError) {
          logger.error("[auth] Welcome bonus log failed", txError, { userId });
        }
      } else if (avatarUrl) {
        // Returning user: refresh avatar only.
        await admin.from("users").update({ avatar_url: avatarUrl }).eq("id", userId);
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
