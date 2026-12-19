import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { AutoGuest } from "./AutoGuest";
import { Tr } from "@/components/i18n/Tr";

export const dynamic = "force-dynamic";

const CODE_RE = /^[a-z0-9]{8}$/;

async function findRoom(rawCode: string) {
  const code = rawCode.trim().toLowerCase();
  if (!CODE_RE.test(code)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("rooms")
    .select("id,title,description,state,deadline,prize_pool,total_winners")
    .eq("share_code", code)
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const room = await findRoom(code).catch(() => null);
  if (!room) return { title: "Room not found", robots: "noindex, nofollow" };
  const finished = room.state !== "active" || new Date(room.deadline) <= new Date();
  const description = finished
    ? `The giveaway "${room.title}" has finished. Open Luke App to see the result.`
    : `Join "${room.title}" on Luke App. Tap the link, enter as guest, pick a username and a number. ${room.total_winners} winner${room.total_winners === 1 ? "" : "s"}${room.prize_pool > 0 ? `, prize pool ${room.prize_pool} credits` : ""}.`;
  return {
    title: room.title,
    description,
    robots: "noindex, nofollow",
    openGraph: {
      title: `${room.title} | Luke App`,
      description,
      type: "website",
      images: [{ url: "/og.png", width: 512, height: 512, alt: "Luke App" }],
    },
    twitter: { card: "summary", title: `${room.title} | Luke App`, description, images: ["/og.png"] },
  };
}

/** Public share link: /room/<code>. Signed-in users go straight to the
 *  room; visitors to an open room are signed in as guest automatically,
 *  pick a username once (dashboard modal), then join. Finished or
 *  expired rooms never create a guest account. */
export default async function ShareRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const room = await findRoom(code);
  if (!room) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(`/rooms/${room.id}`);
  const open = room.state === "active" && new Date(room.deadline) > new Date();
  if (!open) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-2xl">{room.title}</h1>
        <p className="mt-3 text-sm font-medium"><Tr k="shareFinished" /></p>
        <Link className="mt-4 font-bold underline" href="/login"><Tr k="signInSeeResult" /></Link>
        <Link className="mt-2 font-bold underline" href="/"><Tr k="backToApp" /></Link>
      </main>
    );
  }
  return <AutoGuest roomId={room.id} title={room.title} />;
}
