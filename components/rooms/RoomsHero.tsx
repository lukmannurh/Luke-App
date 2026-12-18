"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";

export function RoomsHero() {
  const { t } = useTranslation();
  return (
    <section className="brutal rounded-2xl bg-accent p-5 text-accent-foreground">
      <span className="brutal inline-flex rounded-full bg-pink px-3 py-1 text-xs font-bold uppercase tracking-wide text-pink-foreground">
        {t("communityGiveaways")}
      </span>
      <h1 className="mt-3 font-display text-2xl leading-tight tracking-tight">
        {t("pickYourNumber")}
      </h1>
      <Link
        href="/rooms/create"
        id="rooms-create-btn"
        className="brutal-press mt-4 inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-4 font-display text-primary-foreground"
      >
        <Plus className="h-5 w-5" strokeWidth={3} />
        {t("createRoom")}
      </Link>
    </section>
  );
}
