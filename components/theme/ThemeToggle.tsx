"use client";

import { Moon, Sun } from "lucide-react";
import { useMounted } from "@/lib/hooks/useMounted";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const { t } = useTranslation();

  if (!mounted) {
    return (
      <button
        className="w-11 h-11 flex items-center justify-center border-2 border-[var(--color-border)] bg-[var(--color-background)]"
        style={{ boxShadow: "2px 2px 0px var(--color-border)" }}
        aria-label={t("toggleTheme")}
      >
        <span className="opacity-0 h-5 w-5" aria-hidden="true" />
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
      aria-label={t("toggleTheme")}
    >
      {theme === "dark" ? (
        <Moon className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
      ) : (
        <Sun className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
      )}
    </button>
  );
}
