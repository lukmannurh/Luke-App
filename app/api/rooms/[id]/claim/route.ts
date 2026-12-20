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
  const { data: room } = await admin.from("rooms").select("id,host_id,state,title,host_whatsapp,claim_expiry_minutes" as never).eq("id", id).maybeSingle() as { data: { id: string; host_id: string; state: string; title: string; host_whatsapp: string | null; claim_expiry_minutes: number | null } | null };
  const { data: profile } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  return { user, admin, room, isAdmin: profile?.role === "admin" };
}

/** GET: host/admin see all claims (with number); winner sees own only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let q = c.admin.from("prize_claims").select("id,winner_user_id,ewallet_type,ewallet_number,owner_name,name_flag,status,claimed_at,sent_at,verify_code,bank_name,transfer_fee,operator,note" as never).eq("room_id", id);
  if (!(c.isAdmin || c.room.host_id === c.user.id)) q = q.eq("winner_user_id", c.user.id);
  const { data } = await q;
  const hostView = c.isAdmin || c.room.host_id === c.user.id;
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const ids = [...new Set(rows.map((r) => r.winner_user_id as string))];
  const { data: profiles } = ids.length
    ? await c.admin.from("public_profiles").select("id,username").in("id", ids)
    : { data: [] as { id: string; username: string }[] };
  const names = new Map((profiles ?? []).map((pr) => [pr.id, pr.username]));
  const { data: winnerRows } = await c.admin.from("winners")
    .select("user_id,selected_number,sequence").eq("room_id", id);
  const winNum = new Map((winnerRows ?? []).map((w) => [w.user_id, w]));
  const claims = rows.map((cl) => ({
    ...(hostView ? cl : { ...cl, name_flag: null }),
    username: names.get(cl.winner_user_id as string) ?? "Unknown",
    winning_number: winNum.get(cl.winner_user_id as string)?.selected_number ?? null,
    sequence: winNum.get(cl.winner_user_id as string)?.sequence ?? null,
  }));
  // Host WhatsApp is private: only the host/admin and actual winners of
  // this room may see it. Any other signed-in user gets null.
  const isWinner = (winnerRows ?? []).some((w) => w.user_id === c.user.id);
  let hostWhatsapp = hostView || isWinner ? (c.room.host_whatsapp ?? null) : null;
  if ((hostView || isWinner) && !hostWhatsapp) {
    const { data: hostRow } = await c.admin.from("users").select("whatsapp_number" as never)
      .eq("id", c.room.host_id).maybeSingle() as { data: { whatsapp_number: string | null } | null };
    hostWhatsapp = hostRow?.whatsapp_number ?? null;
  }
  return NextResponse.json({ claims, hostWhatsapp, claimExpiryMinutes: c.room.claim_expiry_minutes ?? null });
}

/** POST: two steps. {press:true} locks the claim and stops the 5-minute
 *  timer; then payout details are submitted without time pressure. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const c = await ctx(id);
  if (!c?.room) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!claimLimiter.check(`claim:${c.user.id}`).allowed)
    return NextResponse.json({ error: { message: "Too many claim attempts. Try again later." } }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  if (body.press === true) {
    const { data: result, error } = (await c.admin.rpc("press_claim_tx" as never, {
      p_room_id: id, p_user_id: c.user.id,
    } as never)) as { data: { ok: boolean; code?: string; existing?: boolean; claim?: { id?: string; verify_code?: string | null } } | null; error: unknown };
    if (error || !result) return NextResponse.json({ error: { message: "Claim failed." } }, { status: 500 });
    if (!result.ok) {
      const map: Record<string, [number, string]> = {
        not_winner: [403, "Only a winner of this room can claim."],
        too_late: [409, "Claim time is over. The win passes to a replacement."],
      };
      const [status, message] = map[result.code ?? ""] ?? [409, "Claim rejected."];
      return NextResponse.json({ error: { message } }, { status });
    }
    const claim = result.claim as { id?: string; verify_code?: string | null };
    let code = claim.verify_code ?? null;
    if (claim.id && !code) {
      code = "LK-" + randomBytes(4).toString("hex").toUpperCase();
      await c.admin.from("prize_claims").update({ verify_code: code } as never).eq("id", claim.id);
    }
    if (!result.existing) {
      await sendPush([c.room.host_id], {
        title: "Luke App",
        body: `Pemenang menekan klaim di ${c.room.title}. Detail hadiah menyusul.`,
        url: `/rooms/${id}`,
      });
    }
    return NextResponse.json({ claim: { ...claim, verify_code: code } }, { status: result.existing ? 200 : 201 });
  }
  const type = String(body.ewalletType ?? "");
  const number = String(body.ewalletNumber ?? "").replace(/[\s-]/g, "").replace(/^\+62/, "0");
  const owner = String(body.ownerName ?? "").trim();
  const bankName = String(body.bankName ?? "").trim().slice(0, 60);
  const operator = String(body.operator ?? "").trim().slice(0, 40);
  const note = String(body.note ?? "").trim().slice(0, 200);
  const feeRaw = body.transferFee === "" || body.transferFee == null ? null : Number(body.transferFee);
  const feeOk = feeRaw === null || (Number.isInteger(feeRaw) && feeRaw >= 0 && feeRaw <= 10000000);
  const TYPES = ["DANA", "OVO", "GoPay", "ShopeePay", "LinkAja", "Sakuku", "DOKU", "Bank", "Pulsa", "Lainnya"];
  const detailOk =
    type === "Bank" ? /^\d{6,20}$/.test(number) && bankName.length >= 2 && owner.length >= 3
    : type === "Pulsa" ? /^08\d{8,13}$/.test(number)
    : type === "Lainnya" ? number.length >= 3 && number.length <= 100 && owner.length >= 3
    : /^08\d{8,13}$/.test(number) && owner.length >= 3;
  if (!TYPES.includes(type) || !detailOk || !feeOk)
    return NextResponse.json({ error: { message: "Fill every required field (*) for this prize type with a valid value." } }, { status: 400 });
  const { data: result, error } = await c.admin.rpc("claim_prize_tx", {
    p_room_id: id, p_user_id: c.user.id, p_type: type, p_number: number,
    p_number_hash: hash(number), p_owner_name: owner.length >= 3 ? owner : "Tanpa nama",
  });
  if (error || !result) return NextResponse.json({ error: { message: "Claim failed." } }, { status: 500 });
  if (!result.ok) {
    const map: Record<string, [number, string]> = {
      invalid_name: [400, "Enter the owner name."],
      not_winner: [403, "Only a winner of this room can claim."],
      already_claimed: [409, "You have already claimed for this room."],
    };
    const [status, message] = map[result.code ?? ""] ?? [409, "Claim rejected."];
    return NextResponse.json({ error: { message } }, { status });
  }
  // Unique verification code for this claim. The winner's WhatsApp format
  // carries it; the host matches it in the app. A copied old format has the
  // wrong code and cannot fake a win in another room.
  const existingCode = (result.claim as { verify_code?: string | null } | null)?.verify_code;
  const code = existingCode ?? "LK-" + randomBytes(4).toString("hex").toUpperCase();
  const claimId = (result.claim as { id?: string } | null)?.id;
  if (claimId) await c.admin.from("prize_claims").update({
    ...(existingCode ? {} : { verify_code: code }),
    bank_name: type === "Bank" ? bankName : null,
    transfer_fee: type === "Bank" ? feeRaw : null,
    operator: type === "Pulsa" ? (operator || null) : null,
    note: note || null,
    owner_name: owner || null,
  } as never).eq("id", claimId);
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
  return NextResponse.json({ claim: data });
}
