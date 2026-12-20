"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPWA({ variant = "compact" }: { variant?: "compact" | "large" }) {
  const { t } = useTranslation();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const isStandalone = useSyncExternalStore(
    () => () => {},
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => true,
  );
  const isIOS = useSyncExternalStore(
    () => () => {},
    () => /iphone|ipad|ipod/i.test(window.navigator.userAgent),
    () => false,
  );

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (isStandalone || installed) return null;
  const large = variant === "large";

  if (!deferredPrompt) {
    if (!isIOS || !large) return null;
    return (
      <p className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium">
        <Share className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
        {t("installIosHint")}
      </p>
    );
  }

  return (
    <button
      onClick={async () => {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        setDeferredPrompt(null);
      }}
      className={
        large
          ? "brutal-press flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-display text-lg text-primary-foreground"
          : "brutal-press-sm flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold"
      }
      style={large ? undefined : { background: "var(--color-lime)", color: "var(--color-lime-foreground)", fontFamily: "var(--font-display)" }}
      aria-label={t("installAppAria")}
    >
      <Download className={large ? "h-6 w-6" : "h-4 w-4"} strokeWidth={2.5} aria-hidden="true" />
      {t("downloadApk")}
    </button>
  );
}
