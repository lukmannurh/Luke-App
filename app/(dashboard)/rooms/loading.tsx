// Skeleton shaped like the rooms page: hero banner + room cards.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading rooms">
      <div className="brutal animate-pulse rounded-2xl bg-muted p-5">
        <div className="h-6 w-36 rounded-full bg-card" />
        <div className="mt-3 h-8 w-48 rounded-lg bg-card" />
        <div className="mt-4 h-12 w-40 rounded-xl bg-card" />
      </div>
      <div className="mt-5 flex flex-col gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="brutal animate-pulse rounded-2xl bg-card p-4" style={{ height: 140 }}>
            <div className="h-5 w-2/3 rounded bg-muted" />
            <div className="mt-3 h-4 w-1/3 rounded bg-muted" />
            <div className="mt-5 h-9 w-full rounded-lg bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
