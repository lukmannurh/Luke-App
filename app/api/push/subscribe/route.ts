import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  const sub = await req.json().catch(() => null);
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth || String(sub.keys.p256dh).length < 40 || String(sub.keys.auth).length < 10) return NextResponse.json({ error: "Bad subscription." }, { status: 400 });
  const admin = createAdminClient();
  await admin.from("push_subscriptions" as never).upsert(
    { user_id: user.id, endpoint: sub.endpoint, subscription: sub } as never,
    { onConflict: "endpoint" } as never);
  return NextResponse.json({ ok: true });
}
