"use client";

import { useEffect, useRef, useState, useTransition, useActionState } from "react";
import { deviceFingerprint } from "@/lib/device-fingerprint";
import { signUp, signInWithPassword, loginAsGuest } from "@/app/(auth)/login/actions";
import { Eye, EyeOff, TriangleAlert, VenetianMask } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";

type Mode = "signin" | "signup";

interface EmailAuthFormProps {
  redirectTo?: string;
  mode: Mode;
}

const initialState = { error: null };

/**
 * EmailAuthForm — handles both Email Sign Up and Sign In.
 * Implements Neobrutalism design tokens throughout.
 */
export function EmailAuthForm({ redirectTo = "/", mode }: EmailAuthFormProps) {
  const { t } = useTranslation();
  const [isGuestPending, startGuestTransition] = useTransition();
  const [guestError, setGuestError] = useState<string | null>(null);
  // Synchronous re-entry lock: disabled state only applies after React
  // re-renders, so two rapid clicks could both fire the server action
  // (round-5 audit: double-click threw the error boundary).
  const guestInFlight = useRef(false);
  const [showPassword, setShowPassword] = useState(false);
  // Sent with signup/signin so the welcome bonus is claimed once per device.
  const [fingerprint, setFingerprint] = useState("");
  useEffect(() => { deviceFingerprint().then(setFingerprint).catch(() => {}); }, []);

  const [signInState, signInAction, isSignInPending] = useActionState(
    signInWithPassword,
    initialState
  );
  const [signUpState, signUpAction, isSignUpPending] = useActionState(
    signUp,
    initialState
  );

  const isPending = isSignInPending || isSignUpPending;
  const currentState = mode === "signin" ? signInState : signUpState;
  const codeKeys = {
    example_domain: "exampleDomain",
    wrong_password: "wrongPassword",
    auth_required: "authRequired",
    invalid_email: "invalidEmail",
    password_length: "passwordLength",
    signup_rate_limited: "signupRateLimited",
    email_exists: "emailExists",
    auth_generic: "authGeneric",
  } as const;
  const currentError =
    currentState.code === "signin_locked"
      ? (currentState.waitMinutes ?? 15) === 1
        ? t("signinLockedOne")
        : t("signinLocked").replace("{minutes}", String(currentState.waitMinutes ?? 15))
      : currentState.code && currentState.code in codeKeys
        ? t(codeKeys[currentState.code as keyof typeof codeKeys])
        : currentState.error;
  const currentAction = mode === "signin" ? signInAction : signUpAction;

  function handleGuestLogin() {
    if (guestInFlight.current) return;
    guestInFlight.current = true;
    setGuestError(null);
    startGuestTransition(async () => {
      try {
        const result = await loginAsGuest(undefined, await deviceFingerprint());
        if (result?.error) setGuestError(t("guestFailed"));
      } catch (e) {
        // Server-action redirect throws internally on success; anything
        // else is a real failure and belongs inline, not on the
        // error-boundary page.
        const digest = (e as { digest?: string })?.digest ?? "";
        if (!digest.startsWith("NEXT_REDIRECT")) setGuestError(t("guestFailed"));
      } finally {
        guestInFlight.current = false;
      }
    });
  }

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* ----- Email/Password Form ----- */}
      <form action={currentAction} noValidate className="flex flex-col gap-3">
        <input type="hidden" name="redirectTo" value={redirectTo} />
        <input type="hidden" name="deviceFingerprint" value={fingerprint} />

        {/* Email Field */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="email-input"
            className="text-xs font-black uppercase tracking-wide"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Email
          </label>
          <input
            id="email-input"
            name="email"
            type="email"
            required
            autoComplete={mode === "signup" ? "email" : "username"}
            placeholder="you@example.com"
            disabled={isPending}
            className="w-full px-3 py-3 text-base font-medium border-3 border-[var(--color-border)] bg-[var(--color-background)] outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition-shadow"
            style={{
              boxShadow: "2px 2px 0px var(--color-border)",
              minHeight: "44px",
            }}
          />
        </div>

        {/* Password Field */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="password-input"
            className="text-xs font-black uppercase tracking-wide"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {t("password")}{mode === "signup" && <span className="font-normal normal-case ml-1 text-[var(--color-muted-foreground)]">{t("passwordMin")}</span>}
          </label>
          <div className="relative">
            <input
              id="password-input"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? t("createPassword") : t("yourPassword")}
              minLength={mode === "signup" ? 8 : undefined}
              disabled={isPending}
              className="w-full pl-3 pr-12 py-3 text-base font-medium border-3 border-[var(--color-border)] bg-[var(--color-background)] outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition-shadow"
              style={{
                boxShadow: "2px 2px 0px var(--color-border)",
                minHeight: "44px",
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Eye className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Error Message */}
        {currentError && (
          <div
            role="alert"
            className="neo-card flex items-center justify-center gap-2 p-3 text-sm font-medium text-center"
            style={{
              background: "#fef2f2",
              borderColor: "var(--color-destructive)",
              color: "var(--color-destructive)",
              boxShadow: "var(--shadow-neo-destructive)",
            }}
          >
            <TriangleAlert className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {currentError}
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          id={mode === "signin" ? "email-signin-btn" : "email-signup-btn"}
          disabled={isPending}
          className="neo-btn neo-btn-primary neo-btn-lg neo-btn-full flex items-center justify-center gap-2 mt-2"
          style={{ minHeight: "48px" }}
        >
          {isPending ? (
            <>
              <span
                className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
                aria-hidden="true"
              />
              <span>{mode === "signin" ? t("signingIn") : t("creatingAccount")}</span>
            </>
          ) : (
            <span>{mode === "signin" ? t("signInEmail") : t("createAccount")}</span>
          )}
        </button>
      </form>

      {/* ----- Guest Login Button (Only for Sign In) ----- */}
      {mode === "signin" && (
        <>
          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="flex-1 h-[3px]" style={{ background: "var(--color-border)" }} />
            <span className="text-xs font-black uppercase tracking-widest" style={{ color: "var(--color-muted-foreground)" }}>
              {t("or")}
            </span>
            <div className="flex-1 h-[3px]" style={{ background: "var(--color-border)" }} />
          </div>
          
          <button
            type="button"
            id="guest-login-btn"
            onClick={handleGuestLogin}
            disabled={isGuestPending || isPending}
            className="neo-btn neo-btn-lg neo-btn-full flex items-center justify-center gap-2"
            style={{
              background: "var(--color-accent)",
              color: "var(--color-accent-foreground)",
              borderColor: "var(--color-border)",
              boxShadow: "var(--shadow-neo)",
              minHeight: "48px",
            }}
            aria-label="Play as a guest without creating an account"
          >
            {isGuestPending ? (
              <>
                <span
                  className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
                  aria-hidden="true"
                />
                <span>{t("joiningAsGuest")}</span>
              </>
            ) : (
              <>
                <VenetianMask className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span className="font-black" style={{ fontFamily: "var(--font-display)" }}>
                  {t("playAsGuest")}
                </span>
              </>
            )}
          </button>

          {guestError && (
            <div
              role="alert"
              className="neo-card flex items-center justify-center gap-2 p-3 text-sm font-medium text-center"
              style={{
                background: "#fef2f2",
                borderColor: "var(--color-destructive)",
                color: "var(--color-destructive)",
                boxShadow: "var(--shadow-neo-destructive)",
              }}
            >
              <TriangleAlert className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              {guestError}
            </div>
          )}

          <p className="text-xs text-center" style={{ color: "var(--color-muted-foreground)" }}>
            {t("guestNoRecover")}
          </p>
        </>
      )}
    </div>
  );
}
