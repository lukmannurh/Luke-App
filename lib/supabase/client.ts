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
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "placeholder-anon-key",
    {
      cookieOptions: {
        // Secure in production (https). HttpOnly is not possible here: the
        // browser Supabase client itself reads/writes this cookie, so it
        // must stay readable by JavaScript. XSS defence is the CSP +
        // React escaping; see next.config.ts.
        secure:
          typeof window !== "undefined" &&
          window.location.protocol === "https:",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 400,
      },
    }
  );
}
