"use client";
import { useState } from "react";
import { Link2, Check } from "lucide-react";
export function ShareRoomButton({ shareCode }: { shareCode: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/room/${shareCode}` : `/room/${shareCode}`;
  return (
    <button type="button" className="brutal-press-sm inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-lime px-3 py-1.5 text-sm font-bold text-lime-foreground"
      onClick={async () => {
        if (navigator.share) { try { await navigator.share({ title: "Join my giveaway", url }); return; } catch { /* fall through */ } }
        await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000);
      }}>
      {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
      {copied ? "Link copied" : "Share room link"}
    </button>
  );
}
