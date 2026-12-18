"use client";
import { useEffect, useRef, useState } from "react";
import { loginAsGuest } from "@/app/(auth)/login/actions";
import { deviceFingerprint } from "@/lib/device-fingerprint";
export function AutoGuest({ roomId, title }: { roomId: string; title: string }) {
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    deviceFingerprint().then((fp) => loginAsGuest(`/rooms/${roomId}`, fp))
      .then((r) => { if (r?.error) setError(r.error); })
      .catch((e: unknown) => {
        // Server-action redirect throws internally; anything else is a
        // real failure and must not leave the visitor on "Joining…".
        const digest = (e as { digest?: string })?.digest ?? "";
        if (!digest.startsWith("NEXT_REDIRECT")) {
          setError("Could not join as guest. Check your connection and reload this link.");
        }
      });
  }, [roomId]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-2xl">{title}</h1>
      <p className="mt-3 text-sm font-medium">{error || "Joining as guest… you will pick a username next."}</p>
      {error && <a className="mt-4 font-bold underline" href="/login">Sign in instead</a>}
    </main>
  );
}
