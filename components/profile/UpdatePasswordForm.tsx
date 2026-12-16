"use client";

import { useActionState, useState } from "react";
import { CircleCheck, Eye, EyeOff, TriangleAlert } from "lucide-react";
import { updatePassword } from "@/app/(dashboard)/profile/actions";

export function UpdatePasswordForm() {
  const [state, action, isPending] = useActionState(updatePassword, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="neo-card p-6 flex flex-col gap-4">
      <h2 className="text-xl font-black" style={{ fontFamily: "var(--font-display)" }}>
        Update password
      </h2>
      <form action={action} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="new-password-input"
            className="text-xs font-black uppercase tracking-wide"
            style={{ fontFamily: "var(--font-display)" }}
          >
            New password <span className="font-normal normal-case ml-1 text-[var(--color-muted-foreground)]">(min. 8 characters)</span>
          </label>
          <div className="relative">
            <input
              id="new-password-input"
              name="newPassword"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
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
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center focus:outline-none"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Eye className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {state.error && (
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
            {state.error}
          </div>
        )}

        {state.success && (
          <div
            role="alert"
            className="neo-card flex items-center justify-center gap-2 p-3 text-sm font-medium text-center"
            style={{
              background: "#f0fdf4",
              borderColor: "#16a34a",
              color: "#16a34a",
              boxShadow: "2px 2px 0px #16a34a",
            }}
          >
            <CircleCheck className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {state.success}
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="neo-btn neo-btn-primary mt-2 flex justify-center items-center gap-2"
        >
          {isPending ? (
            <span
              className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
              aria-hidden="true"
            />
          ) : null}
          Update password
        </button>
      </form>
    </div>
  );
}
