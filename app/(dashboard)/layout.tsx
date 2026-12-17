import { Header } from "@/components/layout/Header";
import { MobileNav } from "@/components/layout/MobileNav";
import { GuestOnboardingModal } from "@/components/profile/GuestOnboardingModal";
import { createClient } from "@/lib/supabase/server";

// Layout fetches user profile via Supabase cookies — must be dynamic
export const dynamic = "force-dynamic";

/**
 * Dashboard layout — Lovable AppShell style.
 * Header (sticky top) + main content (max-w-md centered) + MobileNav (sticky bottom).
 * Auth protection is handled by proxy.ts middleware.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  // Verified user, never getSession(): a stale cookie session must not
  // trigger the username gate for a visitor who is not authenticated.
  const { data: { user } } = await supabase.auth.getUser();

  let isAdmin = false;
  let needsUsername = false;

  if (user) {
    const { data, error: profileError } = await supabase.from('users').select('role, username').eq('id', user.id).maybeSingle();
    const profile = data as { role: string, username: string | null } | null;
    isAdmin = profile?.role === 'admin';
    const username = profile?.username ?? null;
    needsUsername =
      !profileError &&
      (!username ||
        username.toLowerCase().includes("guest") ||
        username.toLowerCase().includes("anonymous"));
  }
  return (
    <div className="flex min-h-dvh flex-col bg-background w-full max-w-full overflow-x-hidden relative">
      {user ? <GuestOnboardingModal needsUsername={needsUsername} /> : null}
      <Header />
      <main
        id="main-content"
        className="animate-rise mx-auto w-full max-w-md flex-1 pt-24 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] px-4"
      >
        {children}
      </main>
      <MobileNav isAdmin={isAdmin} />
    </div>
  );
}
