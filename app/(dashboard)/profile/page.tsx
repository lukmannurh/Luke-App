import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/request";
import { UpdateUsernameForm } from "@/components/profile/UpdateUsernameForm";
import { UpdatePasswordForm } from "@/components/profile/UpdatePasswordForm";
import nextDynamic from "next/dynamic";
// Avatar upload pulls image-compression code; split it out of the profile
// page's initial JS and load it after first paint.
const AvatarUpload = nextDynamic(
  () => import("@/components/profile/AvatarUpload").then((m) => m.AvatarUpload),
  { loading: () => <div className="h-24 animate-pulse rounded-2xl bg-muted" aria-hidden="true" /> }
);
import { CreditHistory } from "@/components/profile/CreditHistory";
import { StateBadge } from "@/components/rooms/RoomCard";
import { formatDistanceToNow } from "date-fns";

import { LanguageSelector } from "@/components/profile/LanguageSelector";
import { Coins, UserRound } from "lucide-react";

export const metadata = {
  title: "Profile: Luke App",
};

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = await createClient();
  const user = await getVerifiedUser();
  if (!user) redirect("/login");

  // Fetch all user data in parallel
  const [
    { data: profile },
    { data: participations },
    { count: hostedCount },
    { count: winCount },
    { data: transactions },
  ] = await Promise.all([
    supabase.from("users").select("id, username, avatar_url, created_at, credits, role").eq("id", user.id).single(),
    supabase
      .from("participants")
      .select("room_id, selected_number, rooms(id, title, state, deadline)")
      .eq("user_id", user.id)
      .order("joined_at", { ascending: false })
      .limit(10),
    supabase.from("rooms").select("id", { count: "exact", head: true }).eq("host_id", user.id),
    supabase.from("winners").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
  ]);

  const p = profile;
  const isGuest = user.is_anonymous === true || user.user_metadata?.is_guest === true;
  const providers = (user.identities ?? []).map((i) => i.provider);
  const hasPassword = !isGuest && providers.includes("email");

  return (
    <>
      <h1 className="font-display text-3xl leading-tight tracking-tight">Profile</h1>
      <p className="mt-1 text-sm font-medium text-muted-foreground">
        Credits and room history.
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
          <p className="font-display text-xl leading-none">{p?.username ?? "Anonymous"}</p>
          <p className="mt-1 text-sm font-medium">{isGuest ? "Guest account" : user.email}</p>
          <span className="brutal-press-sm mt-2 inline-flex items-center gap-1.5 rounded-lg bg-coin px-2.5 py-0.5 font-display text-sm text-coin-foreground">
            <Coins className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            {(p?.credits ?? 0).toLocaleString()} credits
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Joined" value={participations?.length ?? 0} accent="bg-sky text-sky-foreground" />
        <Stat label="Wins" value={winCount ?? 0} accent="bg-lime text-lime-foreground" />
        <Stat label="Hosted" value={hostedCount ?? 0} accent="bg-pink text-pink-foreground" />
      </div>

      {/* Transactions */}
      <CreditHistory transactions={transactions || []} />

      {/* Recent activity */}
      {participations && participations.length > 0 && (
        <section className="mt-6">
          <h2 className="font-display text-lg">Recent Activity</h2>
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
                      Number #{p.selected_number} · {formatDistanceToNow(new Date(room.deadline), { addSuffix: true })}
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
        <h2 className="font-display text-lg">Account Settings</h2>
        <div className="mt-3 flex flex-col gap-4">


          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">Language / Bahasa</h3>
            <div className="mt-3">
              <LanguageSelector />
            </div>
          </div>
          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">Change Username</h3>
            <div className="mt-3">
              <UpdateUsernameForm currentUsername={p?.username ?? ""} />
            </div>
          </div>
          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">Change Password</h3>
            <div className="mt-3">
              {hasPassword ? (
              <UpdatePasswordForm />
            ) : (
              <p className="text-sm font-medium text-muted-foreground">
                {isGuest
                  ? "Guest accounts have no password. Sign in with email or Google to keep this account."
                  : "You sign in with Google, so there is no password to change."}
              </p>
            )}
            </div>
          </div>
          <div className="brutal rounded-2xl bg-card p-5 text-card-foreground">
            <h3 className="font-display text-base">Profile Photo</h3>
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
