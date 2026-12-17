import { notFound, redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { AutoGuest } from "./AutoGuest";

export const dynamic = "force-dynamic";

/** Public share link: /room/<code>. Signed-in users go straight to the
 *  room; visitors are signed in as guest automatically, pick a username
 *  once (dashboard modal), then join. */
export default async function ShareRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("id,title").eq("share_code", code.toLowerCase()).maybeSingle();
  if (!room) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(`/rooms/${room.id}`);
  return <AutoGuest roomId={room.id} title={room.title} />;
}
