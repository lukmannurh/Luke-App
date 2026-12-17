"use client";

import { useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { useCachedQuery } from "@/lib/client-cache";
import { fetchPublicProfiles, profileOrUnknown } from "@/lib/public-profiles";
import { RoomList } from "@/components/rooms/RoomList";
import type { RoomListItem, RoomState } from "@/lib/types";

/** Room list read browser -> Supabase Singapore, cached across tabs. */
export function RoomsClient() {
  const supabase = useMemo(() => createClient(), []);
  const { data: rooms, loading, error } = useCachedQuery<RoomListItem[]>(
    "rooms-list",
    async () => {
      const { data, error } = await supabase
        .from("rooms")
        .select(
          "id, host_id, title, description, min_number, max_number, deadline, total_winners, prize_pool, state, created_at, share_code, participants(count)"
        )
        .order("created_at", { ascending: false })
        .range(0, 19);
      if (error) throw error;
      const rows = data ?? [];
      const hosts = await fetchPublicProfiles(supabase, rows.map((r) => r.host_id));
      // Expired rooms are resolved by the per-minute database cron.
      return rows.map((row) => ({
        id: row.id,
        host_id: row.host_id,
        host: profileOrUnknown(hosts, row.host_id),
        title: row.title,
        description: row.description,
        min_number: row.min_number,
        max_number: row.max_number,
        deadline: row.deadline,
        total_winners: row.total_winners,
        state: row.state as RoomState,
        created_at: row.created_at,
        prize_pool: row.prize_pool ?? 0,
        share_code: (row as { share_code?: string }).share_code,
        participant_count: row.participants?.[0]?.count ?? 0,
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
  return <RoomList rooms={rooms} />;
}
