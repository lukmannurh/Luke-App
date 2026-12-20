import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

/** Host WhatsApp number for winner claim confirmation (own row only). */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const admin = createAdminClient();
  const { data } = await admin.from("users").select("whatsapp_number" as never)
    .eq("id", user.id).maybeSingle() as { data: { whatsapp_number: string | null } | null };
  return NextResponse.json({ whatsappNumber: data?.whatsapp_number ?? "" });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  let number = String(body.whatsappNumber ?? "").replace(/\D/g, "");
  if (number.startsWith("0")) number = "62" + number.slice(1);
  else if (number.startsWith("8")) number = "62" + number;
  if (number !== "" && !/^62\d{8,13}$/.test(number))
    return NextResponse.json({ error: "Enter a valid WhatsApp number, e.g. 081234567890." }, { status: 400 });
  const admin = createAdminClient();
  const { error } = await admin.from("users")
    .update({ whatsapp_number: number || null } as never).eq("id", user.id);
  if (error) return NextResponse.json({ error: "Failed to save." }, { status: 500 });
  return NextResponse.json({ whatsappNumber: number });
}
