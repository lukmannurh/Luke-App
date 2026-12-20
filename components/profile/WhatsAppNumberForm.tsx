"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/components/i18n/LanguageContext";

export function WhatsAppNumberForm() {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/profile/whatsapp").then((r) => r.json())
      .then((d) => setValue(d.whatsappNumber ?? "")).catch(() => {});
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    // Accept 08…, 62…, +62… (spaces/dashes/dots ignored); save as 62….
    let normalized = value.replace(/\D/g, "");
    if (normalized.startsWith("0")) normalized = "62" + normalized.slice(1);
    else if (normalized.startsWith("8")) normalized = "62" + normalized;
    if (normalized !== "" && !/^62\d{8,13}$/.test(normalized)) {
      toast.dismiss("whatsapp-toast");
      toast.error(t("whatsappInvalid"), { id: "whatsapp-toast" });
      return;
    }
    setBusy(true);
    const r = await fetch("/api/profile/whatsapp", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ whatsappNumber: normalized }),
    });
    const d = await r.json().catch(() => ({})); setBusy(false);
    toast.dismiss("whatsapp-toast");
    if (!r.ok) { toast.error(t("whatsappInvalid"), { id: "whatsapp-toast" }); return; }
    setValue(d.whatsappNumber ?? "");
    toast.success(t("hostWhatsappSaved"), { id: "whatsapp-toast" });
  }
  return (
    <form onSubmit={save} className="mt-4 flex flex-col gap-2">
      <label className="text-sm font-bold" htmlFor="host-whatsapp">{t("hostWhatsappLabel")}</label>
      <p className="text-sm font-medium text-muted-foreground">{t("hostWhatsappHint")} {t("whatsappFormatHint")}</p>
      <input id="host-whatsapp" value={value} onChange={(e) => setValue(e.target.value)}
        placeholder={t("whatsappPlaceholder")} autoComplete="tel" inputMode="tel"
        className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" />
      <button disabled={busy} className="brutal-press min-h-[48px] rounded-xl bg-lime px-4 font-bold text-lime-foreground disabled:opacity-50">
        {t("hostWhatsappSave")}
      </button>
    </form>
  );
}
