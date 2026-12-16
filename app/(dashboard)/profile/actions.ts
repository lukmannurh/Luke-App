"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export type ProfileActionState = { error?: string; success?: string };

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

/**
 * Set the caller's username, creating the profile row if it is missing.
 * A missing row used to make the client update match 0 rows with no error,
 * so the UI reported success while nothing was saved. Self-heal here:
 * a brand-new profile starts with 500 credits + one Welcome Bonus entry.
 */
async function setUsername(username: string): Promise<ProfileActionState> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "Not authenticated." };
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
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) {
    const { data: updated, error } = await admin
      .from("users")
      .update({ username })
      .eq("id", user.id)
      .select("id");
    if (error) {
      return { error: error.code === "23505" ? "Username already taken. Please choose another." : "Failed to update username." };
    }
    if (!updated || updated.length === 0) {
      return { error: "Failed to update username." };
    }
  } else {
    const { error } = await admin.from("users").insert({
      id: user.id,
      email: user.email ?? `guest-${user.id}@guest.giveawayapp.com`,
      username,
      avatar_url: null,
      credits: 500,
    });
    if (error) {
      return { error: error.code === "23505" ? "Username already taken. Please choose another." : "Failed to save username." };
    }
    await admin
      .from("transactions")
      .insert({ user_id: user.id, amount: 500, description: "Welcome Bonus" });
  }

  revalidatePath("/", "layout");
  revalidatePath("/profile");
  return { success: "Username updated successfully!" };
}

export async function claimUsername(username: string): Promise<ProfileActionState> {
  return setUsername(username.trim());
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
  const newPassword = formData.get("newPassword")?.toString();

  if (!newPassword || newPassword.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    return { error: error.message };
  }

  return { success: "Password updated successfully!" };
}

export async function updateAvatarUrl(avatarUrl: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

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
