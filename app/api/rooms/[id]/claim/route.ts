import { NextResponse, type NextRequest } from "next/server";
import { createHash, randomBytes } from "crypto";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { claimLimiter } from "@/lib/utils/rate-limit";
import { sendPush } from "@/lib/push";

const hash = (v: string) => createHash("sha256").update("luke-ewallet:" + v).digest("hex");

async function ctx(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("id,host_id,state,title").eq("id", id).maybeSingle();
  const { data: profile } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  return { user, admin, room, isAdmin: profile?.role === "admin" };
}

/** GET: host/admin see all claims (with number); winner sees own only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let q = c.admin.from("prize_claims").select("id,winner_user_id,ewallet_type,ewallet_number,owner_name,name_flag,status,claimed_at,sent_at,verify_code" as never).eq("room_id", id);
  if (!(c.isAdmin || c.room.host_id === c.user.id)) q = q.eq("winner_user_id", c.user.id);
  const { data } = await q;
  const hostView = c.isAdmin || c.room.host_id === c.user.id;
  const claims = ((data ?? []) as unknown as Record<string, unknown>[]).map((cl: Record<string, unknown>) => hostView ? cl : { ...cl, name_flag: null });
  return NextResponse.json({ claims });
}

/** POST: winner claims with e-wallet. One number = one account, one win/30d. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!claimLimiter.check(`claim:${c.user.id}`).allowed)
    return NextResponse.json({ error: { message: "Too many claim attempts. Try again later." } }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const type = String(body.ewalletType ?? "");
  const number = String(body.ewalletNumber ?? "").replace(/[\s-]/g, "").replace(/^\+62/, "0");
  const owner = String(body.ownerName ?? "").trim();
  const TYPES = ["DANA", "OVO", "GoPay", "ShopeePay", "LinkAja", "Sakuku", "DOKU", "Bank", "Pulsa", "Lainnya"];
  const detailOk =
    type === "Bank" ? /^\d{6,20}$/.test(number)
    : type === "Lainnya" ? number.length >= 3 && number.length <= 100
    : /^08\d{8,13}$/.test(number);
  if (!TYPES.includes(type) || !detailOk || owner.length < 3)
    return NextResponse.json({ error: { message: "Enter a valid prize type, detail (number/account/contact) and owner name." } }, { status: 400 });
  const { data: result, error } = await c.admin.rpc("claim_prize_tx", {
    p_room_id: id, p_user_id: c.user.id, p_type: type, p_number: number,
    p_number_hash: hash(number), p_owner_name: owner,
  });
  if (error || !result) return NextResponse.json({ error: { message: "Claim failed." } }, { status: 500 });
  if (!result.ok) {
    const map: Record<string, [number, string]> = {
      invalid_name: [400, "Enter the owner name."],
      not_winner: [403, "Only a winner of this room can claim."],
      already_claimed: [409, "You have already claimed for this room."],
      number_bound: [409, "This detail is already bound to another account."],
      number_recent_win: [409, "This detail already won within the last 30 days."],
      name_recent_win: [409, "This owner name already won within the last 30 days. One owner name can only win once per 30 days."],
    };
    const [status, message] = map[result.code ?? ""] ?? [409, "Claim rejected."];
    return NextResponse.json({ error: { message } }, { status });
  }
  // Unique verification code for this claim. The winner's WhatsApp format
  // carries it; the host matches it in the app. A copied old format has the
  // wrong code and cannot fake a win in another room.
  const code = "LK-" + randomBytes(4).toString("hex").toUpperCase();
  const claimId = (result.claim as { id?: string } | null)?.id;
  if (claimId) await c.admin.from("prize_claims").update({ verify_code: code } as never).eq("id", claimId);
  // Tell the host at once: push to their registered devices. The Home-tab
  // badge (claims-pending) covers hosts without push.
  await sendPush([c.room.host_id], {
    title: "Luke App",
    body: `Klaim pemenang masuk di ${c.room.title}. Buka room untuk cek dan kirim hadiahnya.`,
    url: `/rooms/${id}`,
  });
  return NextResponse.json({ claim: { ...(result.claim as object), verify_code: code } }, { status: 201 });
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
  if (status === "cancelled") {
    // Free BOTH 30-day locks: the owner name and the e-wallet number.
    // (Before this, cancel freed the name only, so a redrawn replacement
    // using the same number stayed blocked for 30 days.)
    await c.admin.from("ewallet_name_wins").update({ last_win_at: null }).eq("claim_id", body.claimId);
    const numberHash = (data as { number_hash?: string }).number_hash;
    if (numberHash)
      await c.admin.from("ewallet_bindings").update({ last_win_at: null }).eq("number_hash", numberHash);
  }
  return NextResponse.json({ claim: data });
}
