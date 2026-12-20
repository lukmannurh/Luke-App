"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { pushSupported, registerPushSubscription } from "@/lib/push-client";

const CHOICE_KEY = "luke-push-choice"; // "granted" | "later"
const SESSION_KEY = "luke-push-dismissed-session";
const REGISTERED_KEY = "luke-push-registered";

/**
 * First-visit notification opt-in. Browsers block permission prompts
 * without a user gesture, so we show our own clear offer first and only
 * trigger the browser prompt from the Allow button.
 * - Allow  -> browser prompt; on grant, subscription is registered.
 * - Later  -> hidden for this session and remembered; not shown again.
 * - Already granted -> subscription is (re)registered silently.
 * - Already denied  -> never shown.
 */
export function PushPrompt() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported()) return;
    if (Notification.permission === "denied") return;
    if (Notification.permission === "granted") {
      // Keep the server subscription fresh (guest sign-in may have
      // happened after the permission was granted).
      if (!localStorage.getItem(REGISTERED_KEY)) {
        registerPushSubscription().then((ok) => {
          if (ok) localStorage.setItem(REGISTERED_KEY, "1");
        });
      }
      return;
    }
    // permission === "default": first visit offer.
    if (localStorage.getItem(CHOICE_KEY)) return;
    if (sessionStorage.getItem(SESSION_KEY)) return;
    const timer = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  async function allow() {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        localStorage.setItem(CHOICE_KEY, "granted");
        const ok = await registerPushSubscription();
        if (ok) localStorage.setItem(REGISTERED_KEY, "1");
        setVisible(false);
      } else if (perm === "denied") {
        localStorage.setItem(CHOICE_KEY, "later");
        setVisible(false);
      } else {
        // Prompt dismissed without a choice: treat like Later.
        later();
      }
    } catch {
      later();
    } finally {
      setBusy(false);
    }
  }

  function later() {
    localStorage.setItem(CHOICE_KEY, "later");
    sessionStorage.setItem(SESSION_KEY, "1");
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={t("pushPromptTitle")}
      className="neo-card fixed inset-x-3 bottom-24 z-[55] mx-auto max-w-md p-4"
      style={{ background: "var(--color-card)" }}
    >
      <div className="flex items-start gap-3">
        <span className="brutal flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-coin text-coin-foreground">
          <Bell className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-black leading-tight">{t("pushPromptTitle")}</p>
          <p className="mt-1 text-sm font-medium text-muted-foreground">
            {t("pushPromptDesc")}
          </p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={allow}
          disabled={busy}
          className="brutal-press min-h-[48px] flex-1 rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-60"
        >
          {t("pushPromptAllow")}
        </button>
        <button
          type="button"
          onClick={later}
          disabled={busy}
          className="brutal-press min-h-[48px] flex-1 rounded-xl bg-card px-4 font-bold text-card-foreground disabled:opacity-60"
        >
          {t("pushPromptLater")}
        </button>
      </div>
    </div>
  );
}
