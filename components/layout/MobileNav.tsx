"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  const [pendingClaims, setPendingClaims] = useState(0);
  const supabase = useMemo(() => createClient(), []);
  const myId = session?.userId ?? null;
  // Host claim badge: poll pending winner claims so a new claim lights the
  // Home tab even without push. Refresh on tab change and every 30s.
  useEffect(() => {
    if (!myId) return;
    let cancelled = false;
    const load = () =>
      fetch("/api/host/claims-pending")
        .then((r) => r.json())
        .then((d) => { if (!cancelled) setPendingClaims(Number(d.count ?? 0)); })
        .catch(() => {});
    load();
    const id = window.setInterval(() => { if (!document.hidden) load(); }, 8000);
    return () => { cancelled = true; window.clearInterval(id); };
  }, [myId, pathname]);
  const pathnameRef = useRef(pathname);
  const myIdRef = useRef(myId);
  useEffect(() => {
    pathnameRef.current = pathname;
    myIdRef.current = myId;
  }, [pathname, myId]);

  // Opening chat marks everything read, persistently per user, so the dot
  // does not reappear after leaving the tab or reloading. The badge is
  // derived from pathname, so no state reset is needed here.
  useEffect(() => {
    if (pathname === "/chat") {
      const timer = window.setTimeout(() => setHasUnread(false), 0);
      if (myId) {
        try {
          window.localStorage.setItem(`luke-chat-last-read:${myId}`, new Date().toISOString());
        } catch {
          // Storage unavailable; in-memory reset still applies.
        }
      }
      return () => window.clearTimeout(timer);
    }
  }, [pathname, myId]);

  // On load (or user change), detect messages that arrived while away.
  useEffect(() => {
    if (!myId || pathnameRef.current === "/chat") return;
    let cancelled = false;
    (async () => {
      let lastRead: string | null = null;
      try {
        lastRead = window.localStorage.getItem(`luke-chat-last-read:${myId}`);
      } catch {
        lastRead = null;
      }
      if (!lastRead) {
        // First run for this user: treat history as read, no false dot.
        try {
          window.localStorage.setItem(`luke-chat-last-read:${myId}`, new Date().toISOString());
        } catch {
          // Ignore storage failures.
        }
        return;
      }
      const { data } = await supabase
        .from("global_chat")
        .select("created_at,user_id")
        .order("created_at", { ascending: false })
        .limit(1);
      if (cancelled) return;
      const latest = data?.[0];
      if (latest && latest.user_id !== myId && latest.created_at > lastRead) {
        setHasUnread(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [myId, supabase]);

  useEffect(() => {
    // Subscribe once; refs keep pathname/user current without resubscribing.
    // Reactions and deletes are UPDATE/DELETE, so they never light the dot.
    const channel = supabase
      .channel("mobile-nav-chat")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "global_chat" },
        (payload) => {
          const sender = (payload.new as { user_id?: string } | null)?.user_id;
          if (pathnameRef.current !== "/chat" && sender !== myIdRef.current) {
            setHasUnread(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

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
          badgeCount={pendingClaims}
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
  badgeCount,
  onNavigate,
}: {
  href: string;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  id: string;
  active: boolean;
  badge?: boolean;
  badgeCount?: number;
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
      {!!badgeCount && badgeCount > 0 && (
        <span aria-label={t("pendingClaims")} className="absolute top-0.5 right-1 flex min-h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#FF4500] px-1 text-[11px] font-black text-white border-2 border-black">
          {badgeCount > 9 ? "9+" : badgeCount}
        </span>
      )}
    </Link>
  );
}
