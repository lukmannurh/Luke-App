import type { Metadata } from "next";
import { RoomsClient } from "@/components/rooms/RoomsClient";
import { RoomsHero } from "@/components/rooms/RoomsHero";

export const metadata: Metadata = {
  title: { absolute: "Room: Luke App" },
  description: "Join a room and pick your number before the deadline.",
};

/** Static shell; room data loads client-side from Supabase Singapore. */
export default function RoomsPage() {
  return (
    <>
      <RoomsHero />
      <div className="mt-5">
        <RoomsClient />
      </div>
    </>
  );
}
