import { connection } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import nextDynamic from "next/dynamic";

// Recharts is heavy; load it only on the admin route, after first paint.
const DashboardCharts = nextDynamic(
  () => import("@/components/admin/DashboardCharts").then((m) => m.DashboardCharts),
  { loading: () => <div className="brutal mt-6 h-64 rounded-2xl bg-card" aria-label="Loading charts" /> }
);

export const metadata = {
  title: "Admin Dashboard | Giveaway App",
};

// Uses Supabase service role at runtime — prevent static prerendering
export const dynamic = "force-dynamic";


export default async function AdminPage() {
  await connection();
  const supabaseAuth = await createClient();
  await supabaseAuth.auth.getUser(); // Ensures session is valid (middleware handles redirect)


  // One aggregate RPC (migration 015): exact counts at any scale, no
  // listUsers page cap and no whole-table sums in JS.
  const supabaseAdmin = createAdminClient();
  const { data: stats } = await supabaseAdmin.rpc("admin_stats");
  const totalUsers = stats?.total_users ?? 0;
  const guestUsers = stats?.guest_users ?? 0;
  const verifiedUsers = totalUsers - guestUsers;
  const guestRatio = totalUsers > 0 ? Math.round((guestUsers / totalUsers) * 100) : 0;
  const activeRoomsCount = stats?.active_rooms ?? 0;
  const completedRoomsCount = stats?.completed_rooms ?? 0;
  const totalCredits = stats?.total_credits ?? 0;
  const totalWinnersCount = stats?.total_winners ?? 0;
  const totalPrizeDistributed = stats?.prizes_given ?? 0;
  const overdueRoomsCount = stats?.overdue_rooms ?? 0;

  const distributionData = [
    { name: "Verified Users", value: verifiedUsers, color: "var(--color-primary)" },
    { name: "Guest Users", value: guestUsers, color: "var(--color-muted-foreground)" },
  ];

  const growthData = (stats?.growth ?? []).map((g) => ({
    name: new Date(`${g.day}T00:00:00Z`).toLocaleDateString("en-US", {
      weekday: "short",
      timeZone: "UTC",
    }),
    users: g.users,
    rooms: g.rooms,
  }));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-black mb-2" style={{ fontFamily: "var(--font-display)" }}>
        Admin Dashboard
      </h1>
      
      {/* 10 Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 grid-cols-2 gap-4">
        <MetricCard title="Total Users" value={totalUsers} />
        <MetricCard title="Verified Users" value={verifiedUsers} color="var(--color-primary)" />
        <MetricCard title="Guest Users" value={guestUsers} color="var(--color-muted-foreground)" />
        <MetricCard title="Guest Ratio" value={`${guestRatio}%`} />
        <MetricCard title="Active Rooms" value={activeRoomsCount || 0} color="var(--color-success)" />
        <MetricCard title="Completed Rooms" value={completedRoomsCount || 0} />
        <MetricCard title="Total Winners" value={totalWinnersCount || 0} color="var(--color-accent)" />
        <MetricCard title="Credits in Sys" value={totalCredits} />
        <MetricCard title="Prizes Given" value={totalPrizeDistributed} color="var(--color-primary)" />
        
        {/* System Health */}
        <div className="neo-card p-4 flex flex-col justify-center" style={{ borderColor: overdueRoomsCount && overdueRoomsCount > 0 ? "var(--color-destructive)" : "var(--color-success)" }}>
          <div className="text-xs font-bold text-[var(--color-muted-foreground)] uppercase tracking-wider mb-1">
            System Health
          </div>
          <div className="text-2xl font-black" style={{ color: overdueRoomsCount && overdueRoomsCount > 0 ? "var(--color-destructive)" : "var(--color-success)" }}>
            {overdueRoomsCount && overdueRoomsCount > 0 ? `${overdueRoomsCount} Overdue` : "Healthy"}
          </div>
        </div>
      </div>

      {/* Charts Area */}
      <DashboardCharts growthData={growthData} distributionData={distributionData} />
    </div>
  );
}

function MetricCard({ title, value, color }: { title: string; value: string | number; color?: string }) {
  return (
    <div className="neo-card p-4 flex flex-col justify-center">
      <div className="text-xs font-bold text-[var(--color-muted-foreground)] uppercase tracking-wider mb-1 truncate">
        {title}
      </div>
      <div className="text-2xl font-black truncate" style={{ color: color || "inherit" }}>
        {value}
      </div>
    </div>
  );
}
