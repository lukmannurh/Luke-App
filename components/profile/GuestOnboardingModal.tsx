"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/components/i18n/LanguageContext";

export function GuestOnboardingModal({
  isGuest,
  username,
}: {
  isGuest: boolean;
  username: string | null;
}) {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useTranslation();
  
  // Needs a new username if it's a guest AND username is missing, or contains "guest" or "anonymous"
  const needsUsername =
    isGuest &&
    (!username ||
      username.toLowerCase().includes("guest") ||
      username.toLowerCase().includes("anonymous"));

  const [dismissed, setDismissed] = useState(false);
  const isOpen = needsUsername && !dismissed;
  const [newUsername, setNewUsername] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");



  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const candidate = newUsername.trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(candidate) ||
        /guest|anonymous/i.test(candidate)) {
      setError("Use 3-20 letters, numbers or underscores (not 'guest').");
      return;
    }
    
    setIsLoading(true);
    setError("");
    
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError("Not authenticated.");
      setIsLoading(false);
      return;
    }

    const { error: updateError } = await supabase
      .from("users")
      .update({ username: candidate })
      .eq("id", user.id);

    if (updateError) {
      if (updateError.code === "23505") {
        setError("Username already taken. Please choose another.");
      } else {
        setError(updateError.message);
      }
      setIsLoading(false);
      return;
    }

    setDismissed(true);
    router.refresh();
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-900/80 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="guest-onboarding-title">
      <div className="brutal w-full max-w-sm bg-accent p-6 text-accent-foreground rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] animate-rise">
        <h2 id="guest-onboarding-title" className="font-display text-2xl mb-2 leading-tight">{t("guestWelcome")}</h2>
        <p className="text-sm font-medium mb-6">
          {t("guestDesc")}
        </p>
        
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide mb-1">
              {t("guestUsernameLabel")}
            </label>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder={t("guestUsernamePlaceholder")}
              autoFocus autoComplete="username" className="brutal w-full min-h-[48px] rounded-xl border-2 border-black bg-white px-3 py-2 text-base text-black placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-black"
              maxLength={20}
              required
            />
            {error && <p className="mt-1 text-xs font-bold text-red-600">{error}</p>}
          </div>
          
          <button
            type="submit"
            disabled={isLoading}
            className="brutal-press mt-2 w-full min-h-[48px] rounded-xl bg-lime py-3 text-base font-bold text-lime-foreground disabled:opacity-50"
          >
            {isLoading ? t("guestSavingBtn") : t("guestSaveBtn")}
          </button>
        </form>
      </div>
    </div>
  );
}
