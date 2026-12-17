import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/database";

/**
 * Supabase client for use in browser (Client Components).
 * Uses the public anon key — respects RLS policies.
 */
export function createClient() {
  // Placeholder during static prerender without env (local build); real
  // values are inlined by Vercel. No request is made during prerender.
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "placeholder-anon-key"
  );
}
