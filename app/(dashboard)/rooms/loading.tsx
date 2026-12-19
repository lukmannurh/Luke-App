export default function Loading() {
  return (
    <div className="mt-4 flex flex-col gap-4 px-4" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="brutal animate-pulse rounded-2xl bg-card p-4" style={{ height: 140 }} />
      ))}
    </div>
  );
}
