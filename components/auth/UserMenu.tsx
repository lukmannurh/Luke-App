"use client";

import Link from "next/link";

import { useState } from "react";
import Image from "next/image";
import { ChevronDown, Download, History, Home, LoaderCircle, LogOut, UserRound } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { User } from "@/lib/types";

interface UserMenuProps {
  user: User;
}

/**
 * UserMenu — avatar button with a dropdown showing user info and sign-out.
 * Client Component (uses dropdown interaction).
 */
export function UserMenu({ user }: UserMenuProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { t } = useTranslation();

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      // The route handler redirects to /login, but we force a full navigation
      // to ensure all client state is cleared.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears all client state after sign-out
      window.location.href = "/login";
    } catch {
      setIsSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          id="user-menu-trigger"
          aria-label={`User menu for ${user.username}`}
          className="flex items-center gap-2 neo-btn neo-btn-outline neo-btn-sm"
        >
          {/* Avatar */}
          <span className="relative flex-shrink-0 w-7 h-7 border-2 border-[var(--color-border)] overflow-hidden rounded-none">
            {user.avatar_url ? (
              <Image
                src={user.avatar_url}
                alt={user.username}
                fill
                sizes="28px"
                className="object-cover"
              />
            ) : (
              <span
                className="flex items-center justify-center w-full h-full text-xs font-black"
                style={{ background: "var(--color-accent)" }}
                aria-hidden="true"
              >
                {user.username.charAt(0).toUpperCase()}
              </span>
            )}
          </span>

          {/* Username — hidden on very small screens */}
          <span className="hidden sm:block font-bold text-sm max-w-[120px] truncate">
            {user.username}
          </span>

          <ChevronDown className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-52 border-3 border-[var(--color-border)]"
        style={{ boxShadow: "var(--shadow-neo)" }}
      >
        {/* User info header */}
        <div className="px-3 py-2">
          <p className="font-black text-sm truncate" style={{ fontFamily: "var(--font-display)" }}>
            {user.username}
          </p>
          <p className="text-xs truncate" style={{ color: "var(--color-muted-foreground)" }}>
            {user.email}
          </p>
        </div>

        <DropdownMenuSeparator className="border-t-2 border-[var(--color-border)]" />

        <DropdownMenuItem asChild>
          <Link
            href="/"
            id="usermenu-home"
            className="flex items-center gap-2 cursor-pointer font-medium"
          >
            <Home className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {t("home")}
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem asChild>
          <Link
            href="/profile"
            id="usermenu-profile"
            className="flex items-center gap-2 cursor-pointer font-medium"
          >
            <UserRound className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {t("myProfile")}
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem asChild>
          <Link
            href="/rooms/history"
            id="usermenu-history"
            className="flex items-center gap-2 cursor-pointer font-medium"
          >
            <History className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {t("drawingHistory")}
          </Link>
        </DropdownMenuItem>

        <div className="px-2 py-1.5">
          <a
            href="/release/app.apk"
            download="LukeApp.apk"
            target="_blank"
            rel="noopener noreferrer"
            id="usermenu-download-apk"
            className="flex items-center gap-2 cursor-pointer font-medium hover:bg-zinc-100 rounded-sm px-2 py-1.5 text-sm transition-colors"
          >
            <Download className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {t("downloadApk")}
          </a>
        </div>

        <DropdownMenuSeparator className="border-t-2 border-[var(--color-border)]" />

        <DropdownMenuItem
          id="usermenu-signout"
          onSelect={(e) => {
            e.preventDefault();
            handleSignOut();
          }}
          disabled={isSigningOut}
          className="flex items-center gap-2 cursor-pointer font-medium"
          style={{ color: "var(--color-destructive)" }}
        >
          {isSigningOut ? (
            <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          )}
          {isSigningOut ? "Signing out…" : t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
