import { NextResponse, type NextRequest } from "next/server";
import { randomInt } from "crypto";
import { createClient, createAdminClient } from "@/lib/supabase/server";
/** POST: host cancels a winner (e.g. proven dupe) and redraws a replacement
 *  from remaining participants. Credit share moves to the replacement. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: { message: "Sign in." } }, { status: 401 });
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("host_id,state,prize_pool,total_winners").eq("id", id).maybeSingle();
  if (!room || room.host_id !== user.id) return NextResponse.json({ error: { message: "Host only." } }, { status: 403 });
  if (room.state !== "finished") return NextResponse.json({ error: { message: "Draw has not finished." } }, { status: 409 });
  const body = await req.json().catch(() => ({}));
  const cancelledUserId = String(body.cancelledUserId ?? "");
  const { data: winners } = await admin.from("winners").select("*").eq("room_id", id).order("sequence");
  const cancelled = (winners ?? []).find((w) => w.user_id === cancelledUserId);
  if (!cancelled) return NextResponse.json({ error: { message: "That user is not a winner." } }, { status: 400 });
  const { data: parts } = await admin.from("participants").select("user_id,selected_number").eq("room_id", id);
  const winnerIds = new Set((winners ?? []).map((w) => w.user_id));
  const { data: disq } = await admin.from("room_disqualified" as never).select("user_id").eq("room_id", id) as { data: { user_id: string }[] | null };
  const disqIds = new Set((disq ?? []).map((d) => d.user_id));
  const pool = (parts ?? []).filter((p) => !winnerIds.has(p.user_id) && !disqIds.has(p.user_id) && p.user_id !== cancelledUserId);
  const pick = pool.length ? pool[randomInt(pool.length)] : null;
  await admin.from("room_disqualified" as never).insert({ room_id: id, user_id: cancelledUserId, reason: "host" } as never);
  await admin.from("prize_claims").update({ status: "cancelled" }).eq("room_id", id).eq("winner_user_id", cancelledUserId);
  await admin.from("winners").delete().eq("id", cancelled.id);
  let replacement = null;
  if (pick) {
    const seq = Math.max(...(winners ?? []).map((w) => w.sequence), 0) + 1;
    const { data, error } = await admin.from("winners")
      .insert({ room_id: id, user_id: pick.user_id, selected_number: pick.selected_number, sequence: seq }).select().single();
    if (error) return NextResponse.json({ error: { message: "Redraw failed." } }, { status: 500 });
    replacement = data;
  }
  // Move the credit share if there was a pool.
  const share = room.prize_pool > 0 ? Math.floor(room.prize_pool / Math.max(room.total_winners, 1)) : 0;
  if (share > 0) {
    const { data: from } = await admin.from("users").select("credits").eq("id", cancelledUserId).single();
    // No replacement left: the share returns to the host, never vanishes.
    const recipientId = pick ? pick.user_id : room.host_id;
    const { data: to } = await admin.from("users").select("credits").eq("id", recipientId).single();
    if (from && to) {
      await admin.from("users").update({ credits: Math.max(from.credits - share, 0) }).eq("id", cancelledUserId);
      await admin.from("users").update({ credits: to.credits + share }).eq("id", recipientId);
      await admin.from("transactions").insert([
        { user_id: cancelledUserId, amount: -share, description: "Prize cancelled (redraw)" },
        { user_id: recipientId, amount: share, description: pick ? "Prize (redraw)" : "Prize pool refund" },
      ]);
    }
  }
  return NextResponse.json({ replacement });
}
