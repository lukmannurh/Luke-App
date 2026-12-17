"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { guestSignupLimiter } from "@/lib/utils/rate-limit";

// ---------------------------------------------------------------------------
// Shared helper: upsert user profile in the `users` table.
// Uses an untyped client (same pattern as /api/auth/callback) to avoid the
// @supabase/supabase-js v2 generic collapse that turns Insert into never[].
// ---------------------------------------------------------------------------
async function upsertProfile(
  userId: string,
  email: string,
  username: string,
  avatarUrl: string | null
) {
  // Admin client on purpose: this runs right after sign-in inside the same
  // server action, when the new session cookie is not yet in the request
  // cookies. A cookie-based client here is anonymous and the profile insert
  // silently fails RLS, leaving the user with no profile row at all.
  // The caller has already verified the auth user server-side.
  const supabase = createAdminClient();

  // New users (guest, email, or OAuth) start with 500 free credits.
  // ignoreDuplicates: an existing profile is NEVER overwritten here, so
  // returning users keep their balance and claimed username.
  const { data: inserted, error } = await supabase
    .from("users")
    .upsert(
      { id: userId, email, username, avatar_url: avatarUrl, credits: 500 },
      { onConflict: "id", ignoreDuplicates: true }
    )
    .select("id");

  if (error) {
    console.error("[auth] Failed to create user profile:", error.message);
    return;
  }

  if (inserted && inserted.length > 0) {
    // Brand-new profile: log the welcome bonus once.
    const admin = createAdminClient();
    await admin
      .from("transactions")
      .insert({ user_id: userId, amount: 500, description: "Welcome Bonus" });
  } else if (avatarUrl) {
    // Returning user: refresh avatar only, never credits or username.
    await supabase.from("users").update({ avatar_url: avatarUrl }).eq("id", userId);
  }
}

// ---------------------------------------------------------------------------
// Method B: Email & Password — SIGN UP (new account)
// ---------------------------------------------------------------------------
export async function signUp(
  _prevState: { error: string | null },
  formData: FormData
): Promise<{ error: string | null }> {
  const email = (formData.get("email") as string | null)?.trim().toLowerCase();
  const password = formData.get("password") as string | null;

  if (!email || !password) {
    return { error: "Email and password are required." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please enter a valid email address." };
  }
  // Block placeholder/fake domains: accounts on them can never receive mail,
  // and bounced auth email risks the project's email sending privileges.
  const domain = email.split("@")[1];
  const blockedDomains = new Set([
    "guest.giveawayapp.com",
    "giveawayapp.com",
    "example.com",
    "example.org",
    "example.net",
    "test.com",
    "localhost",
  ]);
  if (
    blockedDomains.has(domain) ||
    domain.endsWith(".local") ||
    domain.endsWith(".invalid") ||
    domain.endsWith(".test") ||
    domain.endsWith(".example")
  ) {
    return { error: "Please use a real email address." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const adminAuth = createAdminClient().auth;
  const { error: createError } = await adminAuth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError) {
    if (createError.message.toLowerCase().includes("already registered")) {
      return {
        error: "An account with this email already exists. Please sign in instead.",
      };
    }
    return { error: createError.message };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  const user = data.user;
  if (user) {
    const username =
      user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      email.split("@")[0] ??
      "User";
    await upsertProfile(user.id, user.email!, username, null);
  }

  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Method B: Email & Password — SIGN IN (existing account)
// ---------------------------------------------------------------------------
export async function signInWithPassword(
  _prevState: { error: string | null },
  formData: FormData
): Promise<{ error: string | null }> {
  const email = (formData.get("email") as string | null)?.trim();
  const password = formData.get("password") as string | null;

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    if (
      error.message.toLowerCase().includes("invalid login credentials") ||
      error.message.toLowerCase().includes("invalid_grant")
    ) {
      return { error: "Incorrect email or password. Please try again." };
    }
    return { error: error.message };
  }

  const user = data.user;
  if (user) {
    const username =
      user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      user.email?.split("@")[0] ??
      "User";
    await upsertProfile(
      user.id,
      user.email!,
      username,
      user.user_metadata?.avatar_url ?? null
    );
  }

  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Method C: Guest Login — auto-generated credentials, instant access
// ---------------------------------------------------------------------------
export async function loginAsGuest(): Promise<{ error: string | null }> {
  // True anonymous sign-in: no fake email address, so Supabase never sends
  // a confirmation email that bounces (guest.giveawayapp.com is not a real
  // mailbox and bounced mail risks the project's email sending).
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!guestSignupLimiter.check(`guest:${ip}`).allowed) {
    return { error: "Too many guest accounts from this network. Try again later." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInAnonymously({
    options: { data: { full_name: "Guest", is_guest: true } },
  });

  if (error) {
    return { error: `Guest login failed: ${error.message}` };
  }

  const user = data.user;
  if (user) {
    // Internal placeholder only in the profile table; never an auth email.
    await upsertProfile(user.id, `guest-${user.id}@guest.giveawayapp.com`, "Guest", null);
  }

  revalidatePath("/", "layout");
  redirect("/");
}
