"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { toast } from "sonner";

/** Optional: link a Google account to secure a guest/email account. */
export function LinkGoogleButton() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  async function link() {
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/profile` },
    });
    if (error) { toast.error(t("linkGoogleFailed")); setBusy(false); }
  }
  return (
    <div className="neo-card p-4">
      <p className="text-sm font-medium">{t("linkGoogleDesc")}</p>
      <button type="button" onClick={link} disabled={busy}
        className="brutal-press mt-3 min-h-[48px] w-full rounded-xl bg-card px-4 font-bold disabled:opacity-60">
        {t("linkGoogle")}
      </button>
    </div>
  );
}
