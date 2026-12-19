"use client";

import { useEffect, useState } from "react";
import { GuestOnboardingModal } from "@/components/profile/GuestOnboardingModal";
import { useMySession } from "@/lib/use-my-profile";

const OK_FLAG = "luke-username-ok";

/** Client gate: username prompt decided from cached own profile.
 *  While the session is still loading and this browser has never
 *  confirmed a username, a blocking overlay covers the page so a new
 *  guest never sees the room/home flash before choosing a username. */
export function GuestOnboardingGate() {
  const { data, loading } = useMySession();
  const [knownOk] = useState(
    () => typeof window !== "undefined" && !!window.localStorage.getItem(OK_FLAG)
  );
  const username = data?.profile?.username ?? null;
  const needsUsername =
    !!data?.userId &&
    !!data.profile &&
    (!username ||
      username.toLowerCase().includes("guest") ||
      username.toLowerCase().includes("anonymous"));

  useEffect(() => {
    if (data?.userId && data.profile && !needsUsername) {
      window.localStorage.setItem(OK_FLAG, data.userId);
    }
  }, [data, needsUsername]);

  if (needsUsername) {
    return <GuestOnboardingModal needsUsername credits={data?.profile?.credits ?? 0} />;
  }
  if (loading && !knownOk) {
    return (
      <div className="fixed inset-0 z-[99] flex items-center justify-center bg-background" aria-busy="true">
        <span className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-[var(--color-primary)] border-t-transparent" />
      </div>
    );
  }
  return null;
}
