"use client";

import { useState } from "react";
import { Inbox } from "lucide-react";
import { RoomCard } from "@/components/rooms/RoomCard";
import type { RoomListItem } from "@/lib/types";
import { useTranslation } from "@/components/i18n/LanguageContext";
import type { DictionaryKey } from "@/lib/i18n/dictionaries";

const FILTERS: { key: "all" | "active" | "drawing" | "finished"; labelKey: DictionaryKey }[] = [
  { key: "all", labelKey: "filterAll" },
  { key: "active", labelKey: "active" },
  { key: "drawing", labelKey: "drawing" },
  { key: "finished", labelKey: "finished" },
];

export function RoomList({ rooms }: { rooms: RoomListItem[] }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<"all" | "active" | "drawing" | "finished">("all");
  const filtered = filter === "all" ? rooms : rooms.filter((r) => r.state === filter);

  return (
    <>
      {/* Filter tabs */}
      <div className="mt-3 flex snap-x gap-2 overflow-x-auto px-0.5 pb-3 pt-1 [-webkit-overflow-scrolling:touch]">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`brutal-press-sm min-h-[44px] shrink-0 snap-start whitespace-nowrap rounded-xl px-4 py-2 font-display text-sm ${
              filter === f.key
                ? "bg-primary text-primary-foreground"
                : "bg-card text-card-foreground"
            }`}
          >
            {t(f.labelKey)}
          </button>
        ))}
      </div>

      {/* Room cards */}
      <div className="mt-4 flex flex-col gap-4">
        {filtered.length === 0 ? (
          <div className="brutal flex flex-col items-center justify-center rounded-2xl bg-card p-10 text-center text-card-foreground">
            <Inbox className="h-10 w-10 text-muted-foreground" strokeWidth={2.5} aria-hidden="true" />
            <p className="mt-3 font-display text-lg">{t("noRoomsYet")}</p>
            <p className="mt-1 text-sm font-medium text-muted-foreground">
              {t("tryAnotherFilter")}
            </p>
          </div>
        ) : (
          filtered.map((room, i) => <RoomCard key={room.id} room={room} index={i} />)
        )}
      </div>
    </>
  );
}
