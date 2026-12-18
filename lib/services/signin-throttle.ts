import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Per-account failed sign-in throttle for the app sign-in form.
 * Keyed by a hash of the email (never the raw address), so guessing one
 * account from many IPs still hits the limit: 10 failures in 15 minutes
 * locks the account for 15 minutes. Cleared on success.
 * Direct Supabase Auth API calls bypass this (per-IP token bucket only);
 * that residual is documented in the README.
 * Fail-open on database errors: a throttle outage must not lock every
 * member out of sign-in.
 */
function emailHash(email: string): string {
  return createHash("sha256")
    .update("luke-signin:" + email.trim().toLowerCase())
    .digest("hex");
}

/** Minutes left on the per-account lock, or 0 when not locked. */
export async function signinLockMinutesRemaining(email: string): Promise<number> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("signin_failures" as never)
      .select("locked_until")
      .eq("email_hash", emailHash(email))
      .maybeSingle();
    const lockedUntil = (data as { locked_until: string | null } | null)?.locked_until;
    if (!lockedUntil) return 0;
    const ms = new Date(lockedUntil).getTime() - Date.now();
    return ms > 0 ? Math.max(1, Math.ceil(ms / 60000)) : 0;
  } catch {
    return 0;
  }
}

export async function recordSigninFailure(email: string): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.rpc("record_signin_failure" as never, {
      p_email_hash: emailHash(email),
    } as never);
  } catch {
    // Fail open; the per-IP limiters still apply.
  }
}

export async function clearSigninFailures(email: string): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin
      .from("signin_failures" as never)
      .delete()
      .eq("email_hash", emailHash(email));
  } catch {
    // Stale rows expire with their window; nothing to do.
  }
}
