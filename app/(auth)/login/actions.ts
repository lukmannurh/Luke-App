"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { guestSignupLimiter, signupLimiter, signinLimiter } from "@/lib/utils/rate-limit";
import { ensureProfile } from "@/lib/services/profile.service";
import { signinLockMinutesRemaining, recordSigninFailure, clearSigninFailures } from "@/lib/services/signin-throttle";

// ---------------------------------------------------------------------------
// Method B: Email & Password — SIGN UP (new account)
// ---------------------------------------------------------------------------
export type AuthFormState = {
  error: string | null;
  code?: "signin_locked" | "example_domain" | "wrong_password" | "auth_required" | "invalid_email" | "password_length" | "signup_rate_limited" | "email_exists" | "auth_generic";
  waitMinutes?: number;
};

export async function signUp(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = (formData.get("email") as string | null)?.trim().toLowerCase();
  const password = formData.get("password") as string | null;

  if (!email || !password) {
    return { error: "Email and password are required.", code: "auth_required" };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please enter a valid email address.", code: "invalid_email" };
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
    return { error: "Use a real email address, not an example domain.", code: "example_domain" };
  }
  if (password.length < 8 || password.length > 128) {
    return { error: "Password must be 8-128 characters.", code: "password_length" };
  }
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!signupLimiter.check(`signup:${ip}`).allowed) {
    return { error: "Too many new accounts from this network. Try again later.", code: "signup_rate_limited" };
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
        code: "email_exists",
      };
    }
    return { error: "Something went wrong. Please try again.", code: "auth_generic" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: "Something went wrong. Please try again.", code: "auth_generic" };
  }

  const user = data.user;
  if (user) {
    const username =
      user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      email.split("@")[0] ??
      "User";
    await ensureProfile(user.id, user.email!, username, null, formData.get("deviceFingerprint") as string | null);
  }

  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Method B: Email & Password — SIGN IN (existing account)
// ---------------------------------------------------------------------------
export async function signInWithPassword(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = (formData.get("email") as string | null)?.trim();
  const password = formData.get("password") as string | null;

  if (!email || !password) {
    return { error: "Email and password are required.", code: "auth_required" };
  }
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipLimit = signinLimiter.check(`signin:${ip}:${email.toLowerCase()}`);
  if (!ipLimit.allowed) {
    const waitMinutes = Math.max(1, Math.ceil((ipLimit.resetAt - Date.now()) / 60000));
    return {
      error: `Too many sign-in attempts. Try again in ${waitMinutes} minute${waitMinutes === 1 ? "" : "s"}.`,
      code: "signin_locked",
      waitMinutes,
    };
  }
  // Per-account lock (hashed email, across IPs). Same generic message
  // whether or not the account exists.
  const lockMinutes = await signinLockMinutesRemaining(email);
  if (lockMinutes > 0) {
    return {
      error: `Too many sign-in attempts. Try again in ${lockMinutes} minute${lockMinutes === 1 ? "" : "s"}.`,
      code: "signin_locked",
      waitMinutes: lockMinutes,
    };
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
      await recordSigninFailure(email);
      return { error: "Incorrect email or password", code: "wrong_password" };
    }
    return { error: "Something went wrong. Please try again.", code: "auth_generic" };
  }

  await clearSigninFailures(email);
  const user = data.user;
  if (user) {
    const username =
      user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      user.email?.split("@")[0] ??
      "User";
    await ensureProfile(
      user.id,
      user.email!,
      username,
      user.user_metadata?.avatar_url ?? null,
      formData.get("deviceFingerprint") as string | null
    );
  }

  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Method C: Guest Login — auto-generated credentials, instant access
// ---------------------------------------------------------------------------
export async function loginAsGuest(redirectTo?: string, deviceFingerprint?: string): Promise<{ error: string | null }> {
  // True anonymous sign-in: no fake email address, so Supabase never sends
  // a confirmation email that bounces (guest.giveawayapp.com is not a real
  // mailbox and bounced mail risks the project's email sending).
  const supabase = await createClient();
  // Two tabs opening a share link at once: the second tab must reuse the
  // session the first one created, not mint another anonymous account.
  const { data: { user: existing } } = await supabase.auth.getUser();
  if (existing) {
    redirect(redirectTo && /^\/(rooms|room)\//.test(redirectTo) ? redirectTo : "/");
  }
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!guestSignupLimiter.check(`guest:${ip}`).allowed) {
    return { error: "Too many guest accounts from this network. Try again later." };
  }
  let user;
  try {
    const { data, error } = await supabase.auth.signInAnonymously({
      options: { data: { full_name: "Guest", is_guest: true } },
    });
    if (error) {
      return { error: `Guest login failed: ${error.message}` };
    }
    user = data.user;
    if (user) {
      // Internal placeholder only in the profile table; never an auth email.
      await ensureProfile(user.id, `guest-${user.id}@guest.giveawayapp.com`, "Guest", null, deviceFingerprint);
    }
  } catch {
    // Inline form message, never the error-boundary page (round-5 audit).
    return { error: "Guest login failed. Please try again." };
  }

  revalidatePath("/", "layout");
  redirect(redirectTo && /^\/(rooms|room)\//.test(redirectTo) ? redirectTo : "/");
}
