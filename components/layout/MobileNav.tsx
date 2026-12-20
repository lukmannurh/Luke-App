"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, History, User, ShieldAlert, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useMySession } from "@/lib/use-my-profile";

import { useTranslation } from "@/components/i18n/LanguageContext";

const navItems = [
  { href: "/rooms", labelKey: "home" as const, icon: Home, id: "mobile-nav-home" },
  { href: "/chat", labelKey: "chat" as const, icon: MessageCircle, id: "mobile-nav-chat" },
  { href: "/rooms/history", labelKey: "history" as const, icon: History, id: "mobile-nav-history" },
  { href: "/profile", labelKey: "profile" as const, icon: User, id: "mobile-nav-profile" },
  { href: "/admin", labelKey: "admin" as const, icon: ShieldAlert, id: "mobile-nav-admin" },
];

/**
 * Lovable-style bottom navigation bar.
 * Uniform active states with Neobrutalist blocks.
 */
export function MobileNav() {
  const { data: session } = useMySession();
  const isAdmin = session?.profile?.role === "admin";
  const pathname = usePathname();
  const router = useRouter();
  // Optimistic tab: highlight moves the instant a tab is tapped, without
  // waiting for the server round trip to change the pathname.
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  const setPendingHref = (href: string) => setPending({ href, from: pathname });
  const pendingHref = pending && pending.from === pathname ? pending.href : null;
  // Prefetch every tab once idle so the first switch is already warm.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 300));
    const handle = idle(() => {
      for (const item of navItems) router.prefetch(item.href);
    });
    return () => { if (window.cancelIdleCallback) window.cancelIdleCallback(handle as number); };
  }, [router]);
  const shownPath = pendingHref ?? pathname;
  const { t } = useTranslation();
  const [hasUnread, setHasUnread] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    // Subscribe to global chat
    const channel = supabase
      .channel("mobile-nav-chat")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "global_chat" },
        () => {
          if (pathname !== "/chat") {
            setHasUnread(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [pathname, supabase]);

  if (pathname === "/") return null;

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 w-full z-50 border-t-[3px] border-border bg-background pb-safe"
      aria-label={t("mobileNav")}
    >
      <div className="relative mx-auto flex max-w-md items-stretch justify-between gap-1 px-1.5 py-1.5">
        <NavTab onNavigate={setPendingHref}
          href={navItems[0].href}
          label={t(navItems[0].labelKey)}
          Icon={navItems[0].icon}
          id={navItems[0].id}
          active={shownPath === "/rooms" || shownPath.startsWith("/rooms/") && !shownPath.startsWith("/rooms/history") && !shownPath.startsWith("/rooms/create")}
        />
        <NavTab onNavigate={setPendingHref}
          href={navItems[1].href}
          label={t(navItems[1].labelKey)}
          Icon={navItems[1].icon}
          id={navItems[1].id}
          active={shownPath === "/chat"}
          badge={hasUnread && pathname !== "/chat"}
        />
        <NavTab onNavigate={setPendingHref}
          href={navItems[2].href}
          label={t(navItems[2].labelKey)}
          Icon={navItems[2].icon}
          id={navItems[2].id}
          active={shownPath.startsWith("/rooms/history")}
        />
        <NavTab onNavigate={setPendingHref}
          href={navItems[3].href}
          label={t(navItems[3].labelKey)}
          Icon={navItems[3].icon}
          id={navItems[3].id}
          active={shownPath.startsWith("/profile")}
        />
        {isAdmin && (
          <NavTab onNavigate={setPendingHref}
            href={navItems[4].href}
            label={t(navItems[4].labelKey)}
            Icon={navItems[4].icon}
            id={navItems[4].id}
            active={shownPath.startsWith("/admin")}
          />
        )}
      </div>
    </nav>
  );
}

function NavTab({
  href,
  label,
  Icon,
  id,
  active,
  badge,
  onNavigate,
}: {
  href: string;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  id: string;
  active: boolean;
  badge?: boolean;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Link
      href={href}
      prefetch={true}
      onPointerDown={() => onNavigate(href)}
      onClick={() => onNavigate(href)}
      id={id}
      className={`relative flex min-h-[60px] min-w-0 flex-1 touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 font-display text-xs leading-none [-webkit-tap-highlight-color:transparent] transition-transform duration-75 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.94] ${
        active
          ? "border-2 border-black bg-primary text-primary-foreground shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:shadow-none"
          : "border-2 border-transparent bg-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
      }`}
      aria-current={active ? "page" : undefined}
      aria-label={label}
    >
      <Icon className="pointer-events-none h-[26px] w-[26px] shrink-0" strokeWidth={active ? 2.5 : 2} />
      <span className="pointer-events-none max-w-full truncate">{label}</span>
      {badge && (
        <span aria-label={t("unreadMessages")} className="absolute top-1 right-2 h-3 w-3 rounded-full bg-[#FF4500] border-2 border-black"></span>
      )}
    </Link>
  );
}
