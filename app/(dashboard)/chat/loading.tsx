export default function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-40 animate-pulse rounded-xl border-2 border-border bg-muted" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl border-2 border-border bg-card" />
      ))}
    </div>
  );
}
