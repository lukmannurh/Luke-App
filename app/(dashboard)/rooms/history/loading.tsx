// Skeleton shaped like history: title + finished room rows.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading history" className="flex flex-col gap-3">
      <div className="h-9 w-44 animate-pulse rounded-xl bg-muted" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="brutal animate-pulse rounded-2xl bg-card p-4">
          <div className="h-5 w-1/2 rounded bg-muted" />
          <div className="mt-2 h-4 w-1/3 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
