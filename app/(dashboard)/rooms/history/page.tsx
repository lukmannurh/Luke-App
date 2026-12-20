import type { Metadata } from "next";
import { Suspense } from "react";
import { HistoryClient } from "@/components/rooms/HistoryClient";

export const metadata: Metadata = {
  title: { absolute: "Riwayat undian: Luke App" },
  description: "Completed rooms and their winners.",
};

/** Static shell; history data loads client-side from Supabase Singapore. */
export default function HistoryPage() {
  return (
    <Suspense fallback={<p className="text-sm font-medium animate-pulse text-muted-foreground">Loading history…</p>}>
      <HistoryClient />
    </Suspense>
  );
}
