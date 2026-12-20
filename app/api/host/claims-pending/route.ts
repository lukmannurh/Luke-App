import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

/** GET: how many winner claims in rooms I host are waiting to be sent.
 *  Powers the badge on the Home tab so a host sees new claims at once. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ count: 0 });
  const admin = createAdminClient();
  const { data: rooms } = await admin
    .from("rooms")
    .select("id")
    .eq("host_id", user.id);
  const roomIds = (rooms ?? []).map((r) => r.id);
  if (!roomIds.length) return NextResponse.json({ count: 0 });
  const { count } = await admin
    .from("prize_claims")
    .select("id", { count: "exact", head: true })
    .in("room_id", roomIds)
    .in("status", ["pending_detail", "claimed"]);
  return NextResponse.json({ count: count ?? 0 });
}
