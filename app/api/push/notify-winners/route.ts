import { NextResponse, type NextRequest } from "next/server";
import * as webpush from "web-push";
import { createClient, createAdminClient } from "@/lib/supabase/server";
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
  const { data: secrets } = await admin.from("app_secrets" as never).select("key,value") as { data: { key: string; value: string }[] | null };
  const pub = secrets?.find((s) => s.key === "vapid_public")?.value;
  const priv = secrets?.find((s) => s.key === "vapid_private")?.value;
  if (!pub || !priv) return NextResponse.json({ ok: false });
  try { webpush.setVapidDetails("mailto:admin@lukeapp.id", pub, priv); } catch { return NextResponse.json({ ok: false }); }
  const { data: subs } = await admin.from("push_subscriptions" as never).select("subscription").in("user_id", winnerIds) as { data: { subscription: webpush.PushSubscription }[] | null };
  let sent = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(s.subscription, JSON.stringify({
        title: "Luke App", body: `Kamu menang di ${room.title}! Klaim dalam 5 menit.`, url: `/rooms/${roomId}`,
      }));
      sent++;
    } catch { /* expired subscription */ }
  }
  return NextResponse.json({ ok: true, sent });
}
