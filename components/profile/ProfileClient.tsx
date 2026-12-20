"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useCachedQuery } from "@/lib/client-cache";
import { useMySession } from "@/lib/use-my-profile";
import { UpdateUsernameForm } from "@/components/profile/UpdateUsernameForm";
import { UpdatePasswordForm } from "@/components/profile/UpdatePasswordForm";
import { LinkGoogleButton } from "@/components/profile/LinkGoogleButton";
import { WhatsAppNumberForm } from "@/components/profile/WhatsAppNumberForm";
import nextDynamic from "next/dynamic";
// Avatar upload pulls image-compression code; split it out of the profile
// page's initial JS and load it after first paint.
const AvatarUpload = nextDynamic(
  () => import("@/components/profile/AvatarUpload").then((m) => m.AvatarUpload),
  { loading: () => <div className="h-24 animate-pulse rounded-2xl bg-muted" aria-hidden="true" /> }
);
import { CreditHistory } from "@/components/profile/CreditHistory";
import { StateBadge } from "@/components/rooms/RoomCard";
import { relativeTime } from "@/lib/utils/date";

import { LanguageSelector } from "@/components/profile/LanguageSelector";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { Coins, UserRound } from "lucide-react";

interface ProfileData {
  participations: { room_id: string; selected_number: number; rooms: { id: string; title: string; state: string; deadline: string } | { id: string; title: string; state: string; deadline: string }[] | null }[];
  hostedCount: number;
  winCount: number;
  transactions: never[];
}

/** Profile read browser -> Supabase Singapore, cached across tabs. */
export function ProfileClient() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { t, language } = useTranslation();
  const { data: session } = useMySession();
  const userId = session?.userId ?? null;

  useEffect(() => {
    if (session && !session.userId) router.replace("/login");
  }, [session, router]);

  const { data, loading } = useCachedQuery<ProfileData>(
    `profile-${userId ?? "anon"}`,
    async () => {
      if (!userId) throw new Error("no session");
      const [{ data: participations }, { count: hostedCount }, { count: winCount }, { data: transactions }] =
        await Promise.all([
          supabase.from("participants").select("room_id, selected_number, rooms(id, title, state, deadline)").eq("user_id", userId).order("joined_at", { ascending: false }).limit(10),
          supabase.from("public_rooms").select("id", { count: "exact", head: true }).eq("is_host", true),
          supabase.from("winners").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("transactions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
        ]);
      return {
        participations: (participations ?? []) as ProfileData["participations"],
        hostedCount: hostedCount ?? 0,
        winCount: winCount ?? 0,
        transactions: (transactions ?? []) as never[],
      };
    }
  );

  const p = session?.profile ?? null;
  const participations = data?.participations;
  const hostedCount = data?.hostedCount ?? 0;
  const winCount = data?.winCount ?? 0;
  const transactions = data?.transactions;
  const isGuest = session?.isAnonymous === true;
  const hasPassword = !isGuest && (session?.providers ?? []).includes("email");
  const user = { id: userId ?? "", email: session?.email ?? undefined };

  if (!session || (loading && !p)) {
    return (
      <div aria-busy="true">
        <h1 className="font-display text-3xl leading-tight tracking-tight">{t("profile")}</h1>
        <div className="brutal mt-5 h-28 animate-pulse rounded-2xl bg-card" />
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="brutal h-20 animate-pulse rounded-2xl bg-card" />)}
        </div>
      </div>
    );
  }

  return (
    <>
      <h1 className="font-display text-3xl leading-tight tracking-tight">{t("profile")}</h1>
      <p className="mt-1 text-sm font-medium text-muted-foreground">
        {t("profileSubtitle")}
      </p>

      {/* Avatar + identity card */}
      <div className="brutal mt-5 flex items-center gap-4 rounded-2xl bg-accent p-5 text-accent-foreground">
        <div className="brutal flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-lime text-lime-foreground border-2 border-black">
          {p?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- user avatar on Supabase Storage; lazy + fixed box
            <img src={p.avatar_url} alt="" loading="lazy" className="w-full h-full object-cover rounded-full" />
          ) : (
            <UserRound className="h-8 w-8" strokeWidth={2.5} aria-hidden="true" />
          )}
        </div>
        <div>
          <p className="font-display text-xl leading-none">{p?.username ?? t("anonymous")}</p>
          <p className="mt-1 text-sm font-medium">{isGuest ? t("guestAccount") : user.email}</p>
          <span className="brutal-press-sm mt-2 inline-flex items-center gap-1.5 rounded-lg bg-coin px-2.5 py-0.5 font-display text-sm text-coin-foreground">
            <Coins className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            {(p?.credits ?? 0).toLocaleString(language === "id" ? "id-ID" : "en-US")} {t("credits").toLowerCase()}
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label={t("joined")} value={participations?.length ?? 0} accent="bg-sky text-sky-foreground" />
        <Stat label={t("wins")} value={winCount ?? 0} accent="bg-lime text-lime-foreground" />
        <Stat label={t("hosted")} value={hostedCount ?? 0} accent="bg-pink text-pink-foreground" />
      </div>

      {/* Transactions */}
      <CreditHistory transactions={transactions || []} />

      {/* Recent activity */}
      {participations && participations.length > 0 && (
        <section className="mt-6">
          <h2 className="font-display text-lg">{t("recentActivity")}</h2>
          <div className="mt-3 flex flex-col gap-2">
            {participations.map((p) => {
              const room = Array.isArray(p.rooms) ? p.rooms[0] : p.rooms;
              if (!room) return null;
              return (
                <Link
                  key={p.room_id + p.selected_number}
                  href={`/rooms/${room.id}`}
                  className="brutal-press flex items-center justify-between gap-2 rounded-xl bg-card p-3 text-card-foreground"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold">{room.title}</p>
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("number")} #{p.selected_number} · {relativeTime(room.deadline, language === "id" ? "id-ID" : "en-US")}
                    </p>
                  </div>
                  <StateBadge state={room.state} />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Account settings */}
      <section className="mt-6">
        <h2 className="font-display text-lg">{t("accountSettings")}</h2>
        <div className="mt-3 flex flex-col gap-4">


          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">{t("languageHeading")}</h3>
            <div className="mt-3">
              <LanguageSelector />
            </div>
          </div>
          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">{t("changeUsername")}</h3>
            <div className="mt-3">
              <UpdateUsernameForm currentUsername={p?.username ?? ""} />
            </div>
          </div>
          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">{t("changePassword")}</h3>
            <div className="mt-3">
              {hasPassword ? (
              <UpdatePasswordForm />
            ) : (
              <p className="text-sm font-medium text-muted-foreground">
                {isGuest
                  ? t("guestNoPassword")
                  : t("googleNoPassword")}
              </p>
            )}
            </div>
          </div>
          <WhatsAppNumberForm />
          <LinkGoogleButton />
          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">{t("profilePhoto")}</h3>
            <div className="mt-3">
              <AvatarUpload currentAvatar={p?.avatar_url ?? null} userId={user.id} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className={`brutal rounded-2xl p-4 text-center ${accent}`}>
      <p className="font-display text-2xl leading-none">{value}</p>
      <p className="mt-1 text-xs font-bold uppercase tracking-wide">{label}</p>
    </div>
  );
}
