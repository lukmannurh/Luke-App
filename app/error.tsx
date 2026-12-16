"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="font-display text-3xl">Something broke</h1>
      <p className="text-sm font-medium text-muted-foreground">
        The page hit an error. Your credits and rooms are safe on the server.
      </p>
      <button
        onClick={reset}
        className="brutal-press min-h-[48px] rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground"
      >
        Try again
      </button>
    </main>
  );
}
