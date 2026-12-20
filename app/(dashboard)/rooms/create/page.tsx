import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Coins, Gift } from "lucide-react";
import { CreateRoomForm } from "@/components/rooms/CreateRoomForm";
import { Tr } from "@/components/i18n/Tr";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/request";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: { absolute: "Buat room: Luke App" },
  description: "Create a new giveaway room. Set the number range, deadline, and number of winners.",
};

export const dynamic = "force-dynamic";

/**
 * Create Room page — Lovable UI + existing CreateRoomForm backend logic preserved.
 */
export default async function CreateRoomPage() {
  const supabase = await createClient();
  const user = await getVerifiedUser();
  if (!user) redirect("/login");

  const { data: profileData } = await supabase
    .from("users")
    .select("credits")
    .eq("id", user.id)
    .single();

  const credits = profileData?.credits ?? 0;

  return (
    <>
      <Link
        href="/rooms"
        className="inline-flex min-h-[44px] items-center gap-1 font-display text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> <Tr k="browseRooms" />
      </Link>

      <h1 className="mt-3 flex items-center gap-2 font-display text-3xl leading-tight tracking-tight">
        <Gift className="h-8 w-8 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <Tr k="createRoomHeading" />
      </h1>
      <p className="mt-1 text-sm font-medium text-muted-foreground">
        <Tr k="createRoomIntro" />
      </p>

      {/* Free creation badge */}
      <div className="brutal mt-5 flex items-center justify-between rounded-xl bg-coin p-4 text-coin-foreground">
        <span className="font-bold"><Tr k="creatingRoomFree" /></span>
        <span className="flex items-center gap-1.5 font-display text-xl">
          <Tr k="zeroCredits" />
          <Coins className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-sm font-medium text-muted-foreground">
        <Tr k="createRoomCreditsNote" vars={{ credits }} />
      </p>

      {/* Form */}
      <div className="brutal mt-5 rounded-2xl bg-card p-5 text-card-foreground">
        <CreateRoomForm credits={credits} />
      </div>
    </>
  );
}
