"use client";

import Link from "next/link";
import Image from "next/image";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";
import { UserMenu } from "@/components/auth/UserMenu";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { useMySession } from "@/lib/use-my-profile";

/**
 * AppHeader — client component. Profile/credits read browser -> Supabase
 * Singapore (cached across tabs) so the dashboard layout shell is static
 * and tab navigation never waits on the Vercel US function.
 */
export function Header() {
  const { t } = useTranslation();
  const { data } = useMySession();
  const profile = data?.profile ?? null;

  return (
    <header className="fixed top-0 left-0 right-0 w-full z-50 border-b-[3px] border-border bg-background">
      <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
        <Link href="/rooms" className="flex items-center gap-2" id="header-logo" aria-label="Luke App home">
          <Image src="/icon.svg" alt="Luke App" width={40} height={40} className="flex-shrink-0" />
          <span className="font-display text-lg leading-none tracking-tight whitespace-nowrap">Luke App</span>
        </Link>
        <div className="flex items-center gap-2 pr-2">
          {profile && (
            <span className="brutal flex items-center font-bold px-3 py-1 rounded-xl bg-coin text-sm text-coin-foreground whitespace-nowrap">
              {Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(profile.credits)} {t("credits")}
            </span>
          )}
          <ThemeToggleButton />
          {profile ? (
            <UserMenu user={profile} />
          ) : data && !data.userId ? (
            <Link
              href="/login"
              id="header-signin"
              className="brutal-press-sm flex min-h-[44px] items-center rounded-xl bg-primary px-3 font-display text-sm text-primary-foreground whitespace-nowrap"
            >
              {t("signIn")}
            </Link>
          ) : (
            <span className="h-11 w-11 animate-pulse rounded-xl bg-muted" aria-hidden="true" />
          )}
        </div>
      </div>
    </header>
  );
}
