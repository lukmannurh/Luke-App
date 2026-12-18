"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { usernameLimiter } from "@/lib/utils/rate-limit";
import { claimWelcomeCredits } from "@/lib/services/profile.service";

export type ProfileActionState = { error?: string; success?: string };

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

/**
 * Set the caller's username, creating the profile row if it is missing.
 * A missing row used to make the client update match 0 rows with no error,
 * so the UI reported success while nothing was saved. Self-heal here:
 * a brand-new profile gets the welcome bonus only if this device has
 * not claimed it before (500 credits once per device, else 0).
 */
async function setUsername(username: string, deviceFingerprint?: string): Promise<ProfileActionState> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "Not authenticated." };
  }
  if (!usernameLimiter.check(`username:${user.id}`).allowed) {
    return { error: "Too many username attempts. Try again later." };
  }
  if (!USERNAME_RE.test(username) || /guest|anonymous/i.test(username)) {
    return { error: "Use 3-20 letters, numbers or underscores (not 'guest')." };
  }

  const admin = createAdminClient();
  // Username uniqueness (case-insensitive). No DB unique index yet because
  // legacy duplicates exist; enforce clearly at claim time.
  const { data: taken } = await admin
    .from("users")
    .select("id")
    .ilike("username", username)
    .neq("id", user.id)
    .limit(1);
  if (taken && taken.length > 0) {
    return { error: "Username already taken. Please choose another." };
  }
  const { data: existing } = await admin
    .from("users")
    .select("id, username, username_changed_at")
    .eq("id", user.id)
    .maybeSingle();
  // Cooldown: a claimed username can change at most once per 24 hours.
  if (
    existing?.username &&
    !/guest|anonymous/i.test(existing.username) &&
    existing.username.toLowerCase() !== username.toLowerCase() &&
    existing.username_changed_at &&
    Date.now() - new Date(existing.username_changed_at).getTime() < 24 * 60 * 60 * 1000
  ) {
    return { error: "Username can be changed once per day. Try again tomorrow." };
  }

  if (existing) {
    const { data: updated, error } = await admin
      .from("users")
      .update({ username, username_changed_at: new Date().toISOString() })
      .eq("id", user.id)
      .select("id");
    if (error) {
      return { error: error.code === "23505" ? "Username already taken. Please choose another." : "Failed to update username." };
    }
    if (!updated || updated.length === 0) {
      return { error: "Failed to update username." };
    }
  } else {
    const credits = await claimWelcomeCredits(admin, user.id, deviceFingerprint);
    const { error } = await admin.from("users").insert({
      id: user.id,
      email: user.email ?? `guest-${user.id}@guest.giveawayapp.com`,
      username,
      avatar_url: null,
      credits,
    });
    if (error) {
      return { error: error.code === "23505" ? "Username already taken. Please choose another." : "Failed to save username." };
    }
    if (credits > 0) {
      await admin
        .from("transactions")
        .insert({ user_id: user.id, amount: credits, description: "Welcome Bonus" });
    }
  }

  revalidatePath("/", "layout");
  revalidatePath("/profile");
  return { success: "Username updated successfully!" };
}

export async function claimUsername(username: string, deviceFingerprint?: string): Promise<ProfileActionState> {
  return setUsername(username.trim(), deviceFingerprint);
}

export async function updateUsername(_prevState: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const username = formData.get("username")?.toString()?.trim();
  if (!username) {
    return { error: "Username must be at least 3 characters." };
  }
  return setUsername(username);
}

export async function updatePassword(_prevState: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  // Only email/password accounts have a password. Anonymous guests and
  // Google OAuth users must never get one silently attached here.
  const providers = (user.identities ?? []).map((i) => i.provider);
  if (user.is_anonymous || !providers.includes("email") || !user.email) {
    return { error: "This account does not use a password." };
  }
  const currentPassword = formData.get("currentPassword")?.toString() ?? "";
  const newPassword = formData.get("newPassword")?.toString() ?? "";
  const confirmPassword = formData.get("confirmPassword")?.toString() ?? "";
  if (newPassword.length < 8) return { error: "Password must be at least 8 characters." };
  if (newPassword !== confirmPassword) return { error: "New passwords do not match." };
  if (newPassword === currentPassword) return { error: "New password must differ from the current one." };
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (verifyError) return { error: "Current password is incorrect." };
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { error: error.message };
  await supabase.auth.signOut({ scope: "others" });
  return { success: "Password updated. Other sessions were signed out." };
}

export async function updateAvatarUrl(avatarUrl: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };
  let host = "";
  try { host = new URL(avatarUrl).hostname; } catch { return { error: "Invalid avatar URL." }; }
  if (avatarUrl.length > 500 || !(host.endsWith(".supabase.co") || host.endsWith(".googleusercontent.com"))) {
    return { error: "Invalid avatar URL." };
  }

  const { data: updated, error } = await supabase.from("users")
    .update({ avatar_url: avatarUrl })
    .eq("id", user.id)
    .select("id");

  if (error || !updated || updated.length === 0) {
    return { error: "Failed to update avatar in database." };
  }

  revalidatePath("/profile");
  return { success: true };
}
