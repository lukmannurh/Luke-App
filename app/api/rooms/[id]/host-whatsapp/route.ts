import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { normalizeWhatsapp } from "@/lib/services/rooms.service";

/** POST: host fills the WhatsApp number for THIS room (after a claim
 *  arrives, or any time). No profile setting involved. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("id,host_id").eq("id", id).maybeSingle();
  if (!room || room.host_id !== user.id)
    return NextResponse.json({ error: "Host only." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const number = normalizeWhatsapp(String(body.whatsappNumber ?? ""));
  if (!number) return NextResponse.json({ error: { message: "Enter a valid WhatsApp number." } }, { status: 400 });
  const { error } = await admin.from("rooms").update({ host_whatsapp: number } as never).eq("id", id);
  if (error) return NextResponse.json({ error: { message: "Save failed." } }, { status: 500 });
  return NextResponse.json({ hostWhatsapp: number });
}
