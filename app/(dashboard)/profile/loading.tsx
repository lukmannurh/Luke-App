// Skeleton shaped like profile: avatar card + stat rows.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading profile" className="flex flex-col gap-4">
      <div className="brutal flex animate-pulse items-center gap-4 rounded-2xl bg-card p-5">
        <div className="h-16 w-16 shrink-0 rounded-full bg-muted" />
        <div className="flex-1">
          <div className="h-6 w-32 rounded bg-muted" />
          <div className="mt-2 h-4 w-24 rounded bg-muted" />
        </div>
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl border-2 border-border bg-card" />
      ))}
    </div>
  );
}
