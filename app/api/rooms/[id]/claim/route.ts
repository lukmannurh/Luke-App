import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "crypto";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const hash = (v: string) => createHash("sha256").update("luke-ewallet:" + v).digest("hex");

async function ctx(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("id,host_id,state").eq("id", id).maybeSingle();
  const { data: profile } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  return { user, admin, room, isAdmin: profile?.role === "admin" };
}

/** GET: host/admin see all claims (with number); winner sees own only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let q = c.admin.from("prize_claims").select("id,winner_user_id,ewallet_type,ewallet_number,owner_name,status,claimed_at,sent_at").eq("room_id", id);
  if (!(c.isAdmin || c.room.host_id === c.user.id)) q = q.eq("winner_user_id", c.user.id);
  const { data } = await q;
  return NextResponse.json({ claims: data ?? [] });
}

/** POST: winner claims with e-wallet. One number = one account, one win/30d. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const type = String(body.ewalletType ?? "");
  const number = String(body.ewalletNumber ?? "").replace(/[\s-]/g, "").replace(/^\+62/, "0");
  const owner = String(body.ownerName ?? "").trim();
  if (!["DANA", "OVO", "GoPay", "ShopeePay"].includes(type) || !/^08\d{8,13}$/.test(number) || owner.length < 3)
    return NextResponse.json({ error: { message: "Enter a valid e-wallet type, number (08…) and owner name." } }, { status: 400 });
  const { data: win } = await c.admin.from("winners").select("id").eq("room_id", id).eq("user_id", c.user.id).maybeSingle();
  if (!win) return NextResponse.json({ error: { message: "Only a winner of this room can claim." } }, { status: 403 });
  const nh = hash(number);
  const { data: binding } = await c.admin.from("ewallet_bindings").select("user_id,last_win_at").eq("number_hash", nh).maybeSingle();
  if (binding && binding.user_id !== c.user.id)
    return NextResponse.json({ error: { message: "This e-wallet number is already bound to another account." } }, { status: 409 });
  if (binding?.last_win_at && Date.now() - new Date(binding.last_win_at).getTime() < 30 * 864e5)
    return NextResponse.json({ error: { message: "This e-wallet already won within the last 30 days." } }, { status: 409 });
  const { data: claim, error } = await c.admin.from("prize_claims").insert({
    room_id: id, winner_user_id: c.user.id, ewallet_type: type,
    ewallet_number: number, number_hash: nh, owner_name: owner,
  }).select().single();
  if (error) return NextResponse.json({ error: { message: "You have already claimed for this room." } }, { status: 409 });
  await c.admin.from("ewallet_bindings").upsert({ number_hash: nh, user_id: c.user.id, last_win_at: new Date().toISOString() });
  return NextResponse.json({ claim }, { status: 201 });
}

/** PATCH: host/admin marks sent or cancels a claim. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room || !(c.isAdmin || c.room.host_id === c.user.id))
    return NextResponse.json({ error: { message: "Host only." } }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const status = body.status === "sent" ? "sent" : body.status === "cancelled" ? "cancelled" : null;
  if (!status || !body.claimId) return NextResponse.json({ error: { message: "Invalid." } }, { status: 400 });
  const { data, error } = await c.admin.from("prize_claims")
    .update({ status, sent_at: status === "sent" ? new Date().toISOString() : null })
    .eq("id", body.claimId).eq("room_id", id).select().single();
  if (error) return NextResponse.json({ error: { message: "Update failed." } }, { status: 500 });
  return NextResponse.json({ claim: data });
}
