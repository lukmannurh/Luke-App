import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { isAllowedPushEndpoint } from "@/lib/push";

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  const sub = await req.json().catch(() => null);
  // Endpoint must be a real browser push service: the server POSTs to it
  // later, so arbitrary URLs would be an SSRF primitive.
  if (
    !isAllowedPushEndpoint(sub?.endpoint) ||
    !B64URL.test(String(sub?.keys?.p256dh ?? "")) ||
    String(sub.keys.p256dh).length < 40 || String(sub.keys.p256dh).length > 200 ||
    !B64URL.test(String(sub?.keys?.auth ?? "")) ||
    String(sub.keys.auth).length < 10 || String(sub.keys.auth).length > 100
  ) return NextResponse.json({ error: "Bad subscription." }, { status: 400 });
  const admin = createAdminClient();
  // Cap devices per user so one account cannot flood the table / sends.
  const { count } = await admin.from("push_subscriptions" as never)
    .select("id", { count: "exact", head: true }).eq("user_id", user.id) as { count: number | null };
  const { data: existing } = await admin.from("push_subscriptions" as never)
    .select("id,user_id").eq("endpoint", sub.endpoint).maybeSingle() as { data: { id: string; user_id: string } | null };
  if (!existing && (count ?? 0) >= 10)
    return NextResponse.json({ error: "Too many devices." }, { status: 429 });
  // Store only the fields web-push needs, never arbitrary client JSON.
  const clean = { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
  await admin.from("push_subscriptions" as never).upsert(
    { user_id: user.id, endpoint: sub.endpoint, subscription: clean } as never,
    { onConflict: "endpoint" } as never);
  return NextResponse.json({ ok: true });
}
