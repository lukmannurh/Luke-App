"use client";

import { useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { useCachedQuery } from "@/lib/client-cache";
import type { User } from "@/lib/types";

export interface MySession {
  userId: string | null;
  email: string | null;
  isAnonymous: boolean;
  providers: string[];
  profile: User | null;
}

/** Own session + profile, browser -> Supabase Singapore, cached across tabs. */
export function useMySession() {
  const supabase = useMemo(() => createClient(), []);
  return useCachedQuery<MySession>("my-session", async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user ?? null;
    if (!user)
      return { userId: null, email: null, isAnonymous: false, providers: [], profile: null };
    const { data: profile } = await supabase
      .from("users")
      .select("id, username, avatar_url, created_at, credits, role")
      .eq("id", user.id)
      .maybeSingle();
    return {
      userId: user.id,
      email: user.email ?? null,
      isAnonymous: user.is_anonymous === true,
      providers: (user.identities ?? []).map((i) => i.provider),
      profile: (profile as User | null) ?? null,
    };
  });
}
