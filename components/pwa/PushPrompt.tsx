"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { pushSupported, registerPushSubscription } from "@/lib/push-client";

const CHOICE_KEY = "luke-push-choice"; // "granted" | "later"
const SESSION_KEY = "luke-push-dismissed-session";
const REGISTERED_KEY = "luke-push-registered";
const JOINED_DISMISSED_KEY = "luke-push-joined-dismissed"; // room ids, capped

/** Fired by RoomDetailClient after a number is locked in. */
export const JOINED_ROOM_EVENT = "luke:joined-room";

function joinedDismissedRooms(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(JOINED_DISMISSED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * First-visit notification opt-in. Browsers block permission prompts
 * without a user gesture, so we show our own clear offer first and only
 * trigger the browser prompt from the Allow button.
 * - Allow  -> browser prompt; on grant, subscription is registered.
 * - Later  -> hidden for this session and remembered; not shown again.
 * - Already granted -> subscription is (re)registered silently.
 * - Already denied  -> never shown.
 *
 * Second chance: a user who chose Later on the first offer is asked
 * once more right after locking in a number in a giveaway, with the
 * specific benefit (being told if they win). Later there hides it for
 * that room only; another room may ask once again. Never repeated on
 * every click, and never when permission is granted or denied.
 */
export function PushPrompt() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [variant, setVariant] = useState<"first" | "joined">("first");
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(null);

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

  // Second chance after joining a giveaway / locking in a number.
  useEffect(() => {
    function onJoined(event: Event) {
      if (!pushSupported()) return;
      if (Notification.permission !== "default") return;
      const roomId = (event as CustomEvent<{ roomId?: string }>).detail?.roomId;
      if (!roomId) return;
      if (joinedDismissedRooms().includes(roomId)) return;
      setVariant("joined");
      setJoinedRoomId(roomId);
      setVisible(true);
    }
    window.addEventListener(JOINED_ROOM_EVENT, onJoined);
    return () => window.removeEventListener(JOINED_ROOM_EVENT, onJoined);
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
    if (variant === "joined" && joinedRoomId) {
      const rooms = [...joinedDismissedRooms(), joinedRoomId].slice(-50);
      localStorage.setItem(JOINED_DISMISSED_KEY, JSON.stringify(rooms));
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={t(variant === "joined" ? "pushPromptJoinedTitle" : "pushPromptTitle")}
      className="neo-card fixed inset-x-3 bottom-24 z-[55] mx-auto max-w-md p-4"
      style={{ background: "var(--color-card)" }}
    >
      <div className="flex items-start gap-3">
        <span className="brutal flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-coin text-coin-foreground">
          <Bell className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-black leading-tight">{t(variant === "joined" ? "pushPromptJoinedTitle" : "pushPromptTitle")}</p>
          <p className="mt-1 text-sm font-medium text-muted-foreground">
            {t(variant === "joined" ? "pushPromptJoinedDesc" : "pushPromptDesc")}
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
