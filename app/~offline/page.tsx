export const metadata = {
  title: "Offline — Giveaway App",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="brutal w-full max-w-sm rounded-2xl bg-card p-6 text-center text-card-foreground">
        <p className="text-4xl" aria-hidden="true">📴</p>
        <h1 className="mt-3 font-display text-2xl">You are offline</h1>
        <p className="mt-2 text-sm font-medium text-muted-foreground">
          This page needs a connection. Reconnect, then reload — your rooms and
          credits are safe on the server.
        </p>
      </div>
    </main>
  );
}
