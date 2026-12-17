import type { Metadata } from "next";
import { ProfileClient } from "@/components/profile/ProfileClient";

export const metadata: Metadata = { title: "Profile: Luke App" };

/** Static shell; profile data loads client-side from Supabase Singapore. */
export default function ProfilePage() {
  return <ProfileClient />;
}
