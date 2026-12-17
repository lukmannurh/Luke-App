import { Header } from "@/components/layout/Header";
import { MobileNav } from "@/components/layout/MobileNav";
import { GuestOnboardingGate } from "@/components/profile/GuestOnboardingGate";

/**
 * Dashboard layout — static shell (CDN) so tab navigation is instant.
 * All per-user data loads client-side browser -> Supabase Singapore.
 * Auth protection is handled by proxy.ts.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background w-full max-w-full overflow-x-hidden relative">
      <GuestOnboardingGate />
      <Header />
      <main
        id="main-content"
        className="mx-auto w-full max-w-md flex-1 pt-24 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] px-4"
      >
        {children}
      </main>
      <MobileNav />
    </div>
  );
}
