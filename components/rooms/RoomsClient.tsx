"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { createClient } from "@/lib/supabase/client";
import { useCachedQuery } from "@/lib/client-cache";
import { RoomList } from "@/components/rooms/RoomList";
import type { RoomListItem, RoomState } from "@/lib/types";

/** Room list read browser -> Supabase Singapore, cached across tabs. */
export function RoomsClient() {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | RoomState>("all");
  const supabase = useMemo(() => createClient(), []);
  const { data: rooms, loading, error } = useCachedQuery<RoomListItem[]>(
    "rooms-list",
    async () => {
      // Column-limited view: no host_id, share_code only for the host.
      const { data, error } = await supabase
        .from("public_rooms")
        .select(
          "id, title, description, min_number, max_number, deadline, total_winners, prize_pool, state, created_at, share_code, is_host, host_username, host_avatar_url, participant_count"
        )
        .order("created_at", { ascending: false })
        .range(0, 19);
      if (error) throw error;
      // Expired rooms are resolved by the per-minute database cron.
      return (data ?? []).map((row) => ({
        id: row.id,
        is_host: row.is_host,
        host: { id: "", username: row.host_username ?? "Unknown", avatar_url: row.host_avatar_url },
        title: row.title,
        description: row.description,
        min_number: row.min_number,
        max_number: row.max_number,
        deadline: row.deadline,
        total_winners: row.total_winners,
        state: row.state as RoomState,
        created_at: row.created_at,
        prize_pool: row.prize_pool ?? 0,
        share_code: row.share_code,
        participant_count: row.participant_count ?? 0,
      })) as RoomListItem[];
    }
  );

  if (loading)
    return (
      <div className="mt-4 flex flex-col gap-4" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="brutal animate-pulse rounded-2xl bg-card p-4" style={{ height: 140 }} />
        ))}
      </div>
    );
  if (error || !rooms)
    return <p className="mt-4 text-sm font-medium text-muted-foreground">Failed to load rooms. Pull to retry.</p>;
  const shown = rooms.filter((r) =>
    (filter === "all" || r.state === filter) &&
    (r.title + " " + r.host.username).toLowerCase().includes(query.toLowerCase()));
  return (
    <div>
      <div className="mt-4 flex flex-col gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchRooms")}
          className="neo-input min-h-[48px] w-full px-3" type="search" />
        <div className="flex gap-2">
          {(["all", "active", "finished"] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              className={`brutal-press-sm min-h-[44px] rounded-lg px-3 font-bold ${filter === f ? "bg-primary text-primary-foreground" : "bg-card"}`}>
              {f === "all" ? t("filterAll") : f === "active" ? t("active") : t("finished")}
            </button>
          ))}
        </div>
      </div>
      <RoomList rooms={shown} />
    </div>
  );
}
