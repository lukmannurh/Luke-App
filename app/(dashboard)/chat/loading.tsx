// Skeleton shaped like chat: title, message bubbles, composer.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading chat" className="flex flex-col gap-3">
      <div className="h-9 w-40 animate-pulse rounded-xl bg-muted" />
      {[
        "w-3/5 self-start",
        "w-2/5 self-end",
        "w-4/5 self-start",
        "w-1/2 self-end",
        "w-2/3 self-start",
      ].map((w, i) => (
        <div key={i} className={`h-14 animate-pulse rounded-2xl border-2 border-border bg-card ${w}`} />
      ))}
      <div className="mt-2 h-12 animate-pulse rounded-xl border-2 border-border bg-muted" />
    </div>
  );
}
