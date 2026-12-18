"use client";

import { useState, useEffect, useRef } from "react";
import { calculateTimeLeft, formatCountdown } from "@/lib/utils/date";
import type { TimeLeft } from "@/lib/types";
import { useMounted } from "@/lib/hooks/useMounted";
import { useTranslation } from "@/components/i18n/LanguageContext";

interface CountdownTimerProps {
  /** ISO 8601 UTC timestamp */
  deadline: string;
  /** Called once when the countdown reaches zero */
  onExpire?: () => void;
  /** Show full breakdown (days/hours/min/sec) or compact format */
  variant?: "full" | "compact";
}

/**
 * CountdownTimer — Client Component.
 * Calculates time remaining client-side every second.
 * Uses isMounted guard to prevent hydration mismatches.
 * Visual urgency: warning (orange) at < 5 min, urgent (red) at < 1 min.
 */
export function CountdownTimer({
  deadline,
  onExpire,
  variant = "compact",
}: CountdownTimerProps) {
  const isMounted = useMounted();
  const { t } = useTranslation();
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => calculateTimeLeft(deadline));
  const expiredRef = useRef(false);

  useEffect(() => {
    if (!isMounted) return;

    expiredRef.current = false;

    const tick = () => {
      const tl = calculateTimeLeft(deadline);
      setTimeLeft(tl);

      if (tl.isExpired && !expiredRef.current) {
        expiredRef.current = true;
        onExpire?.();
      }
    };

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [deadline, onExpire, isMounted]);

  // Before mount: show a static placeholder to avoid hydration mismatch
  if (!isMounted) {
    return (
      <span
        className="font-black tabular-nums"
        style={{ fontFamily: "var(--font-display)" }}
        aria-label={t("loadingCountdown")}
      >
        --:--:--
      </span>
    );
  }

  const urgencyClass =
    timeLeft.isExpired || timeLeft.total < 60_000
      ? "timer-urgent"
      : timeLeft.total < 5 * 60_000
      ? "timer-warning"
      : "";

  if (timeLeft.isExpired) {
    return (
      <span
        className={`font-black font-display ${urgencyClass}`}
        style={{ fontFamily: "var(--font-display)" }}
        aria-live="polite"
        aria-label={t("deadlinePassed")}
      >
        {t("countdownEnded")}
      </span>
    );
  }

  if (variant === "full") {
    return (
      <div
        className={`flex gap-2 items-end ${urgencyClass}`}
        aria-live="polite"
        aria-label={`${t("timeRemaining")}: ${formatCountdown(timeLeft)}`}
      >
        {timeLeft.total < 60_000 && (
          <span className="text-sm font-black">{t("closingSoon")}</span>
        )}
        {timeLeft.days > 0 && (
          <TimeUnit value={timeLeft.days} label={t("unitDay")} />
        )}
        <TimeUnit value={timeLeft.hours} label={t("unitHour")} />
        <TimeUnit value={timeLeft.minutes} label={t("unitMinute")} />
        <TimeUnit value={timeLeft.seconds} label={t("unitSecond")} />
      </div>
    );
  }

  return (
    <span
      className={`font-black tabular-nums ${urgencyClass}`}
      style={{ fontFamily: "var(--font-display)" }}
      aria-live="polite"
      aria-label={`${t("timeRemaining")}: ${formatCountdown(timeLeft)}`}
    >
      {formatCountdown(timeLeft)}
    </span>
  );
}

function TimeUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <span
        className="text-2xl font-black tabular-nums"
        style={{ fontFamily: "var(--font-display)", minWidth: "2ch", textAlign: "center" }}
      >
        {String(value).padStart(2, "0")}
      </span>
      <span className="text-xs font-bold" style={{ color: "var(--color-muted-foreground)" }}>
        {label}
      </span>
    </div>
  );
}
