"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, History, Medal, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useCachedQuery } from "@/lib/client-cache";
import { fetchPublicProfiles, profileOrUnknown } from "@/lib/public-profiles";
import { useMySession } from "@/lib/use-my-profile";
import { LocalTime } from "@/components/shared/LocalTime";
import { DeleteRoomButton } from "@/components/rooms/DeleteRoomButton";
import { useTranslation } from "@/components/i18n/LanguageContext";

const PAGE_SIZE = 20;

interface HistoryRoom {
  id: string;
  title: string;
  deadline: string;
  drawing_completed_at: string | null;
  drawing_participant_count: number | null;
  is_host: boolean;
  hostName: string;
  winners: { sequence: number; selected_number: number; username: string }[];
}

/** Draw history read browser -> Supabase Singapore, cached across tabs. */
export function HistoryClient() {
  const { t } = useTranslation();
  const supabase = useMemo(() => createClient(), []);
  const params = useSearchParams();
  const page = Math.max(1, parseInt(params.get("page") ?? "1") || 1);
  const { data: session } = useMySession();
  const currentUserId = session?.userId ?? undefined;

  const { data, loading } = useCachedQuery<{ rooms: HistoryRoom[]; count: number }>(
    `history-${page}`,
    async () => {
      const offset = (page - 1) * PAGE_SIZE;
      // Column-limited view: no host_id; is_host marks the caller's rooms.
      const { data: rows, count, error } = await supabase
        .from("public_rooms")
        .select(
          "id, title, deadline, drawing_completed_at, drawing_participant_count, is_host, host_username",
          { count: "exact" }
        )
        .eq("state", "finished")
        .order("drawing_completed_at", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      const list = rows ?? [];
      const { data: winnerRows } = list.length
        ? await supabase
            .from("winners")
            .select("room_id, sequence, selected_number, user_id")
            .in("room_id", list.map((r) => r.id))
        : { data: [] };
      const winners = winnerRows ?? [];
      const profiles = await fetchPublicProfiles(supabase, winners.map((w) => w.user_id));
      return {
        count: count ?? 0,
        rooms: list.map((r) => ({
          id: r.id,
          title: r.title,
          deadline: r.deadline,
          drawing_completed_at: r.drawing_completed_at,
          drawing_participant_count: r.drawing_participant_count,
          is_host: r.is_host,
          hostName: r.host_username ?? "Unknown",
          winners: winners
            .filter((w) => w.room_id === r.id)
            .sort((a, b) => a.sequence - b.sequence)
            .map((w) => ({
              sequence: w.sequence,
              selected_number: w.selected_number,
              username: profileOrUnknown(profiles, w.user_id).username,
            })),
        })),
      };
    }
  );

  const finished = data?.rooms ?? [];
  const count = data?.count ?? 0;
  const totalPages = Math.ceil(count / PAGE_SIZE);

  return (
    <>
      <h1 className="flex items-center gap-2 font-display text-3xl leading-tight tracking-tight">
        <History className="h-8 w-8 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        {t("drawingHistory")}
      </h1>
      <p className="mt-1 text-sm font-medium text-muted-foreground">
        {loading ? t("loading") : `${count} ${count !== 1 ? t("completedDraws") : t("completedDraw")}`}
      </p>
      <p className="mt-1 text-xs font-medium text-muted-foreground">{t("historyAllNote")}</p>

      {loading ? (
        <div className="mt-5 flex flex-col gap-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="brutal animate-pulse rounded-2xl bg-card p-4" style={{ height: 96 }} />
          ))}
        </div>
      ) : finished.length === 0 ? (
        <div className="brutal mt-5 rounded-2xl bg-card p-10 text-center text-card-foreground">
          <span className="brutal mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky text-sky-foreground">
            <History className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <p className="mt-3 font-display text-lg">{t("noFinishedDraws")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("checkBack")}</p>
          <Link href="/rooms" className="brutal-press mt-4 inline-flex h-11 items-center rounded-xl bg-primary px-4 font-display text-primary-foreground">
            {t("browseRooms")}
          </Link>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-4">
          {finished.map((room) => {
            const top = room.winners[0];
            return (
              <div key={room.id} className="relative">
                <Link
                  href={`/rooms/${room.id}`}
                  id={`history-room-${room.id}`}
                  className="brutal-press flex items-start gap-3 rounded-2xl bg-card p-4 text-card-foreground"
                  aria-label={`View results for ${room.title}`}
                >
                  <span className="brutal flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-coin text-coin-foreground">
                    {top ? <Trophy className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" /> : <Users className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="truncate font-display text-lg leading-tight">{room.title}</h2>
                      <span className="brutal-press-sm flex flex-shrink-0 items-center gap-1 rounded-full bg-lime px-2.5 py-0.5 text-xs font-bold text-lime-foreground">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" /> {t("finished")}
                      </span>
                    </div>
                    {top ? (
                      <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                        <Medal className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                        {top.username} <span className="text-muted-foreground">(#{top.selected_number})</span>
                        {room.winners.length > 1 && <span className="text-muted-foreground"> + {room.winners.length - 1} {t("more")}</span>}
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">{(room.drawing_participant_count ?? 0) > 0 ? t("noWinners") : t("noParticipants")}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-x-3 text-xs font-bold text-muted-foreground">
                      <span>{t("by")} {room.hostName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                        {room.drawing_participant_count ?? 0} {t("participants").toLowerCase()}
                      </span>
                      <span>
                        {room.drawing_completed_at ? (
                          <LocalTime iso={room.drawing_completed_at} format="timestamp" />
                        ) : (
                          <LocalTime iso={room.deadline} format="deadline" />
                        )}
                      </span>
                    </div>
                  </div>
                </Link>
                {currentUserId && room.is_host && (
                  <div className="absolute right-3 top-3">
                    <DeleteRoomButton roomId={room.id} roomTitle={room.title} isFinished hostId={currentUserId} currentUserId={currentUserId} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label={t("historyPagination")}>
          {page > 1 && (
            <Link href={`/rooms/history?page=${page - 1}`} id="history-prev" className="brutal-press-sm inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-card px-4 py-2 font-display text-card-foreground" aria-label="Previous page">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> {t("prev")}
            </Link>
          )}
          <span className="brutal-press-sm rounded-full bg-card px-3 py-0.5 font-display text-xs text-card-foreground">{page} / {totalPages}</span>
          {page < totalPages && (
            <Link href={`/rooms/history?page=${page + 1}`} id="history-next" className="brutal-press-sm inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-card px-4 py-2 font-display text-card-foreground" aria-label="Next page">
              {t("next")} <ArrowRight className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
