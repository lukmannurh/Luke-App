"use client";
import { useEffect, useRef, useState } from "react";
import { loginAsGuest } from "@/app/(auth)/login/actions";
import { deviceFingerprint } from "@/lib/device-fingerprint";
import { useTranslation } from "@/components/i18n/LanguageContext";
export function AutoGuest({ roomId, title }: { roomId: string; title: string }) {
  const { t } = useTranslation();
  const [error, setError] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    deviceFingerprint().then((fp) => loginAsGuest(`/rooms/${roomId}`, fp))
      .then((r) => { if (r?.error) setError(true); })
      .catch((e: unknown) => {
        // Server-action redirect throws internally; anything else is a
        // real failure and must not leave the visitor on "Joining…".
        const digest = (e as { digest?: string })?.digest ?? "";
        if (!digest.startsWith("NEXT_REDIRECT")) setError(true);
      });
  }, [roomId]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-2xl">{title}</h1>
      <p className="mt-3 text-sm font-medium">{error ? t("autoGuestFailed") : t("autoGuestJoining")}</p>
      {error && <a className="mt-4 font-bold underline" href="/login">{t("signInInstead")}</a>}
    </main>
  );
}
