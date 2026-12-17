import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { RoomsClient } from "@/components/rooms/RoomsClient";

export const metadata: Metadata = {
  title: "Rooms: Luke App",
  description: "Join a room and pick your number before the deadline.",
};

/** Static shell; room data loads client-side from Supabase Singapore. */
export default function RoomsPage() {
  return (
    <>
      <section className="brutal rounded-2xl bg-accent p-5 text-accent-foreground">
        <span className="brutal inline-flex rounded-full bg-pink px-3 py-1 text-xs font-bold uppercase tracking-wide text-pink-foreground">
          Community Giveaways
        </span>
        <h1 className="mt-3 font-display text-2xl leading-tight tracking-tight">
          Pick your number.
        </h1>
        <Link
          href="/rooms/create"
          id="rooms-create-btn"
          className="brutal-press mt-4 inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-4 font-display text-primary-foreground"
        >
          <Plus className="h-5 w-5" strokeWidth={3} />
          Create Room
        </Link>
      </section>
      <div className="mt-5">
        <RoomsClient />
      </div>
    </>
  );
}
