"use client";

import { useMounted } from "@/lib/hooks/useMounted";
import { formatTimestamp, formatDeadline, relativeTime } from "@/lib/utils/date";
import { useTranslation } from "@/components/i18n/LanguageContext";

interface LocalTimeProps {
  iso: string;
  format?: "timestamp" | "deadline" | "relative";
  className?: string;
}

/**
 * Client component to safely render local timezones without SSR hydration mismatch.
 */
export function LocalTime({ iso, format = "timestamp", className }: LocalTimeProps) {
  const mounted = useMounted();
  const { language } = useTranslation();
  const locale = language === "id" ? "id-ID" : "en-US";

  if (!mounted) {
    return <span className={className}>--</span>;
  }

  let text = "";
  if (format === "timestamp") text = formatTimestamp(iso, locale);
  else if (format === "deadline") text = formatDeadline(iso, locale);
  else if (format === "relative") text = relativeTime(iso, locale);

  return <span className={className}>{text}</span>;
}
