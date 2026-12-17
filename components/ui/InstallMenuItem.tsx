"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// One aligned menu row: PWA install prompt when the browser offers it,
// otherwise the APK download. iOS gets the manual hint in the label.
export function InstallMenuItem({ label }: { label: string }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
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
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (isStandalone) return null;

  return (
    <DropdownMenuItem
      id="usermenu-install"
      className="flex items-center gap-2 cursor-pointer font-medium"
      onSelect={(e) => {
        e.preventDefault();
        if (deferredPrompt) {
          void deferredPrompt.prompt();
          setDeferredPrompt(null);
        } else if (!isIOS) {
          window.open("/release/app.apk", "_blank", "noopener,noreferrer");
        }
      }}
    >
      <Download className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      {isIOS && !deferredPrompt ? "Install: Share, then Add to Home Screen" : label}
    </DropdownMenuItem>
  );
}
