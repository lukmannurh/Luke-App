import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { sendPush } from "@/lib/push";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  const { roomId } = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("id,host_id,title,state").eq("id", roomId).maybeSingle();
  if (!room || room.state !== "finished") return NextResponse.json({ ok: false });
  const { data: winners } = await admin.from("winners").select("user_id").eq("room_id", roomId);
  const winnerIds = (winners ?? []).map((w) => w.user_id);
  if (room.host_id !== user.id && !winnerIds.includes(user.id)) return NextResponse.json({ ok: false });
  // sendPush enforces the push-endpoint allowlist (SSRF guard).
  const sent = await sendPush(winnerIds, {
    title: "Luke App",
    body: `Kamu menang di ${room.title}! Segera klaim hadiahmu.`,
    url: `/rooms/${roomId}`,
  });
  return NextResponse.json({ ok: true, sent });
}
