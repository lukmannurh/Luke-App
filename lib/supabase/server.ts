import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/types/database";

/**
 * Supabase client for use in Server Components, Server Actions, and API routes.
 * Reads the session from cookies — respects RLS policies.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, { ...options, maxAge: 60 * 60 * 24 * 400, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" })
            );
          } catch {
            // setAll may be called from a Server Component where cookies cannot be set.
            // This is safe to ignore — the middleware handles session refresh.
          }
        },
      },
    }
  );
}

/**
 * Supabase admin client using the service role key.
 * BYPASSES RLS — only use in trusted server-side contexts (drawing endpoint, cron job).
 * NEVER expose this client to the browser.
 */
export function createAdminClient() {
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll() { return []; },
        setAll() {},
      },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
