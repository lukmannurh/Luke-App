"use client";

import Link from "next/link";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { LocalTime } from "@/components/shared/LocalTime";
import { Users, Trophy, Clock, Gift, Hash } from "lucide-react";
import type { RoomListItem } from "@/lib/types";

// Accent colour palette — matches Lovable's accentBg map
const ACCENT_COLORS: Record<string, string> = {
  lime: "bg-lime text-lime-foreground",
  pink: "bg-pink text-pink-foreground",
  sky: "bg-sky text-sky-foreground",
  coin: "bg-coin text-coin-foreground",
};

/**
 * Derives a deterministic accent colour from the room ID.
 */
function getAccent(id: string): string {
  const keys = Object.keys(ACCENT_COLORS);
  const idx = id.charCodeAt(0) % keys.length;
  return ACCENT_COLORS[keys[idx]] ?? ACCENT_COLORS.lime;
}

export function StateBadge({ state }: { state: string }) {
  const { t } = useTranslation();
  if (state === "active")
    return (
      <span className="brutal-press-sm inline-flex items-center gap-1.5 rounded-full bg-lime px-2.5 py-0.5 text-xs font-bold text-lime-foreground">
        <span className="h-2 w-2 shrink-0 rounded-full border border-current bg-emerald-500" aria-hidden="true" />
        {t("active")}
      </span>
    );
  if (state === "drawing")
    return (
      <span className="brutal-press-sm inline-flex items-center gap-1.5 rounded-full bg-pink px-2.5 py-0.5 text-xs font-bold text-pink-foreground">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full border border-current bg-rose-500" aria-hidden="true" />
        {t("drawing")}
      </span>
    );
  return (
    <span className="brutal-press-sm inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-0.5 text-xs font-bold text-card-foreground">
      <span className="h-2 w-2 shrink-0 rounded-full border border-current bg-zinc-400" aria-hidden="true" />
      {t("finished")}
    </span>
  );
}

export function RoomCard({ room, index = 0 }: { room: RoomListItem; index?: number }) {
  const { t } = useTranslation();
  const accentClass = getAccent(room.id);

  return (
    <Link
      href={`/rooms/${room.id}`}
      id={`room-card-${room.id}`}
      style={{ animationDelay: `${index * 60}ms` }}
      className="brutal-press animate-rise block rounded-2xl bg-card p-4 p-4 text-card-foreground"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`brutal flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl ${accentClass}`}
        >
          <Gift className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <StateBadge state={room.state} />
      </div>

      <h2 className="mt-3 font-display text-lg leading-tight tracking-tight">{room.title}</h2>
      <p className="mt-1 text-sm font-medium text-muted-foreground">{t("by")} {room.host.username}</p>

      <div className="mt-3 flex items-center gap-2">
        <span className="brutal flex items-center gap-1 rounded-lg bg-coin px-2.5 py-1 font-display text-sm tabular-nums text-coin-foreground">
          <Hash className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          {room.min_number}–{room.max_number}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-muted-foreground">
        <span className="flex items-center gap-1">
          <Users className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> {room.participant_count}
        </span>
        <span className="flex items-center gap-1">
          <Trophy className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> {room.total_winners} {room.total_winners !== 1 ? t("winners") : t("winner")}
        </span>
        <span className="flex items-center gap-1">
          <Clock className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> <LocalTime iso={room.deadline} format="deadline" />
        </span>
      </div>
    </Link>
  );
}
