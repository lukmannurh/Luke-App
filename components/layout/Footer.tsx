import Link from "next/link";

/**
 * Footer — Server Component. Minimal, neobrutalism-styled.
 */
export function Footer() {
  return (
    <footer
      className="mt-auto py-6 px-4 text-center pb-24 md:pb-6"
      style={{
        borderTop: "3px solid var(--color-border)",
        background: "var(--color-muted)",
      }}
    >
      <p
        className="hidden md:block text-sm font-bold"
        style={{ fontFamily: "var(--font-display)", color: "var(--color-muted-foreground)" }}
      >
        Luke App · Created by Lil Luke Son of Owi
      </p>
      <p
        className="block md:hidden text-sm font-bold"
        style={{ fontFamily: "var(--font-display)", color: "var(--color-muted-foreground)" }}
      >
        Created by Lil Luke Son of Owi
      </p>
      <p className="mt-2 flex items-center justify-center gap-4 text-xs font-bold">
        <Link href="/terms" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Terms</Link>
        <Link href="/privacy" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Privacy</Link>
      </p>
    </footer>
  );
}
