import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@/lib/types";

/**
 * Per-request memoization: layout, Header, and the page each used to call
 * auth.getUser() (a US function -> Singapore Auth round trip) and query the
 * profile separately. React cache() collapses those to one call per request.
 * Verified user only, never getSession(): a stale cookie must not trigger
 * the username gate or show a balance for a signed-out visitor.
 */
export const getVerifiedUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getMyProfile = cache(async (): Promise<User | null> => {
  const user = await getVerifiedUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("users")
    .select("id, username, avatar_url, created_at, credits, role")
    .eq("id", user.id)
    .maybeSingle();
  return (data as User | null) ?? null;
});
