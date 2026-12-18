"use client";

import { GuestOnboardingModal } from "@/components/profile/GuestOnboardingModal";
import { useMySession } from "@/lib/use-my-profile";

/** Client gate: username prompt decided from cached own profile. */
export function GuestOnboardingGate() {
  const { data } = useMySession();
  const username = data?.profile?.username ?? null;
  const needsUsername =
    !!data?.userId &&
    !!data.profile &&
    (!username ||
      username.toLowerCase().includes("guest") ||
      username.toLowerCase().includes("anonymous"));
  if (!needsUsername) return null;
  return <GuestOnboardingModal needsUsername credits={data?.profile?.credits ?? 0} />;
}
