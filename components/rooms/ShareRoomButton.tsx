"use client";
import { useState } from "react";
import { Link2, Check } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";
export function ShareRoomButton({ shareCode }: { shareCode: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const url = typeof window !== "undefined" ? `${window.location.origin}/room/${shareCode}` : `/room/${shareCode}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (!ok) throw new Error("copy failed");
    }
    setState("copied");
    setTimeout(() => setState("idle"), 2000);
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2" aria-live="polite">
      <button type="button" className="brutal-press-sm inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-lime px-3 py-1.5 text-sm font-bold text-lime-foreground"
        onClick={async () => {
          if (navigator.share) {
            try { await navigator.share({ title: t("joinMyGiveaway"), url }); return; }
            catch (e) {
              if (e instanceof DOMException && e.name === "AbortError") return;
            }
          }
          try { await copy(); } catch { setState("failed"); }
        }}>
        {state === "copied" ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
        {state === "copied" ? t("linkCopied") : t("shareRoomLink")}
      </button>
      {state === "failed" && <span className="text-sm font-bold" role="alert">{t("copyFailed")} {url}</span>}
    </span>
  );
}
