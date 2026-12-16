"use client";

import { useMounted } from "@/lib/hooks/useMounted";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  if (!mounted) {
    return (
      <button
        className="w-11 h-11 flex items-center justify-center border-2 border-[var(--color-border)] bg-[var(--color-background)]"
        style={{ boxShadow: "2px 2px 0px var(--color-border)" }}
        aria-label="Toggle theme"
      >
        <span className="opacity-0">☀️</span>
      </button>
    );
  }

  return (
    <button
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      className="w-11 h-11 flex items-center justify-center border-2 border-[var(--color-border)] transition-colors hover:bg-[var(--color-muted)]"
      style={{ 
        boxShadow: "2px 2px 0px var(--color-border)",
        background: theme === "dark" ? "var(--color-muted)" : "var(--color-background)"
      }}
      aria-label="Toggle theme"
    >
      <span className="text-lg" aria-hidden="true">
        {theme === "dark" ? "🌙" : "☀️"}
      </span>
    </button>
  );
}
