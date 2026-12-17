import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
/** DELETE: host removes a participant before the draw. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: { message: "Sign in." } }, { status: 401 });
  const admin = createAdminClient();
  const { data: room } = await admin.from("rooms").select("host_id,state").eq("id", id).maybeSingle();
  if (!room || room.host_id !== user.id) return NextResponse.json({ error: { message: "Host only." } }, { status: 403 });
  if (room.state !== "active") return NextResponse.json({ error: { message: "Room is no longer active." } }, { status: 409 });
  const { error } = await admin.from("participants").delete().eq("id", pid).eq("room_id", id);
  if (error) return NextResponse.json({ error: { message: "Remove failed." } }, { status: 500 });
  return NextResponse.json({ ok: true });
}
