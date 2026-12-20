"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useMounted } from "@/lib/hooks/useMounted";
import { useTranslation } from "@/components/i18n/LanguageContext";

export function ThemeToggleButton() {
  const { resolvedTheme: theme, setTheme } = useTheme();
  const mounted = useMounted();
  const { t } = useTranslation();

  if (!mounted) {
    return (
      <button
        aria-label={t("toggleTheme")}
        className="brutal-press-sm flex h-11 w-11 items-center justify-center rounded-xl bg-card text-card-foreground"
      >
        <span className="opacity-0 h-6 w-6" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={t("toggleTheme")}
      className="brutal-press-sm flex h-11 w-11 items-center justify-center rounded-xl bg-card text-card-foreground"
    >
      {theme === "dark" ? (
        <Sun className="h-6 w-6" strokeWidth={2.5} />
      ) : (
        <Moon className="h-6 w-6" strokeWidth={2.5} />
      )}
    </button>
  );
}
