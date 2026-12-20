import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { getVerifiedUser } from "@/lib/supabase/request";
import { Hero } from "@/components/landing/Hero";
import { BentoFeatures } from "@/components/landing/BentoFeatures";
import { Tr } from "@/components/i18n/Tr";

export const metadata: Metadata = {
  title: { absolute: "Luke App: Pilih nomor, tunggu undiannya" },
  description:
    "Community giveaway rooms. Creating a room is free, draws run automatically at the deadline, and new users start with 500 credits.",
};

export const dynamic = "force-dynamic";

/**
 * Root page — public landing page for guests, redirect to /rooms for auth users.
 * This is deliberately NOT protected by middleware so anyone can see it.
 */
export default async function HomePage() {
  const user = await getVerifiedUser();

  // Authenticated users go straight to the room browser
  if (user) {
    redirect("/rooms");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {/* Minimal landing header removed to use global header */}

      <main className="flex-1">
        <Hero />
        <BentoFeatures />
      </main>

      {/* Sticky CTA bar */}
      <div className="sticky bottom-0 z-40 border-t-[3px] border-border bg-background px-4 py-3">
        <div className="mx-auto max-w-md">
          <Link
            href="/rooms/create"
            id="landing-cta-btn"
            className="brutal-press flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary font-display text-lg text-primary-foreground"
            aria-label="Buat room giveaway"
          >
            <Plus className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
            <Tr k="createRoom" />
          </Link>
        </div>
      </div>
      <footer className="text-center py-4 text-sm font-medium"><Tr k="footerText" /></footer>
    </div>
  );
}
