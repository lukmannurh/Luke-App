import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, SearchX } from "lucide-react";

export const metadata: Metadata = {
  title: "Not found: Luke App",
};

/**
 * Global 404 page — shown when a route or resource is not found.
 */
export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="neo-card p-10 text-center max-w-md w-full">
        <div className="text-7xl font-black mb-4" style={{ fontFamily: "var(--font-display)" }}>
          404
        </div>
        <span className="brutal mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-pink text-pink-foreground">
          <SearchX className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <h1
          className="text-2xl font-black mb-2"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Page not found
        </h1>
        <p className="mb-6" style={{ color: "var(--color-muted-foreground)" }}>
          This page does not exist, or the room was deleted.
        </p>
        <Link href="/" id="not-found-home-btn" className="neo-btn neo-btn-primary inline-flex min-h-[44px] items-center gap-2">
          <ArrowLeft className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
          Back to home
        </Link>
      </div>
    </main>
  );
}
