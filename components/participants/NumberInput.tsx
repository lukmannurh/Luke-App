"use client";

import { useState, useRef } from "react";
import { Check, TriangleAlert, X } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";

interface NumberInputProps {
  roomId: string;
  minNumber: number;
  maxNumber: number;
  takenNumbers: number[];
  selectedNumber?: number | null;
  onSelect: (number: number) => void;
}

/**
 * NumberInput — Client Component.
 * Used for ranges > 500. Lets participants type their number directly.
 * Checks availability against the API before confirming selection.
 */
export function NumberInput({
  roomId,
  minNumber,
  maxNumber,
  takenNumbers,
  selectedNumber,
  onSelect,
}: NumberInputProps) {
  const { t, language } = useTranslation();
  const numLocale = language === "id" ? "id-ID" : "en-US";
  const [value, setValue] = useState<string>(
    selectedNumber ? String(selectedNumber) : ""
  );
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<"available" | "taken" | "error" | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const takenSet = new Set(takenNumbers);
  const parsedValue = parseInt(value);
  const inRange =
    !isNaN(parsedValue) && parsedValue >= minNumber && parsedValue <= maxNumber;

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    setValue(v);
    setCheckResult(null);

    // Debounce availability check
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const num = parseInt(v);
    if (isNaN(num) || num < minNumber || num > maxNumber) return;

    // Quick local check first
    if (takenSet.has(num)) {
      setCheckResult("taken");
      return;
    }

    setIsChecking(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/rooms/${roomId}/participants`);
        const data = await res.json();
        const taken = new Set<number>(
          (data.takenNumbers as number[]) ?? []
        );
        setCheckResult(taken.has(num) ? "taken" : "available");
      } catch {
        setCheckResult("error");
      } finally {
        setIsChecking(false);
      }
    }, 500);
  }

  function handleConfirm() {
    if (!inRange || checkResult === "taken") return;
    onSelect(parsedValue);
  }

  const inputBorderClass =
    checkResult === "available"
      ? "neo-input"
      : checkResult === "taken" || checkResult === "error"
      ? "neo-input neo-input-error"
      : "neo-input";

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold" style={{ color: "var(--color-muted-foreground)" }}>
        {t("rangeLabel")} {minNumber.toLocaleString(numLocale)} – {maxNumber.toLocaleString(numLocale)} (
        {(maxNumber - minNumber + 1).toLocaleString(numLocale)} {t("numbersLabel")})
      </p>

      {/* Current selection badge */}
      {selectedNumber && (
        <div className="neo-badge neo-badge-primary inline-flex items-center gap-1.5">
          <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          {t("yourPick")} {selectedNumber}
        </div>
      )}

      {/* Number input + check */}
      <div className="flex gap-2 items-start">
        <div className="flex-1">
          <label htmlFor="number-direct-input" className="block text-sm font-bold mb-1">
            {t("enterYourNumber")}
          </label>
          <input
            id="number-direct-input"
            type="number"
            value={value}
            onChange={handleChange}
            min={minNumber}
            max={maxNumber}
            step={1}
            placeholder={`${minNumber}–${maxNumber}`}
            className={inputBorderClass}
            aria-describedby="number-input-feedback"
            aria-invalid={checkResult === "taken" || checkResult === "error"}
          />
        </div>

        <button
          id="number-input-confirm"
          type="button"
          onClick={handleConfirm}
          disabled={
            !inRange ||
            isChecking ||
            checkResult === "taken" ||
            checkResult === "error"
          }
          className="neo-btn neo-btn-primary mt-6"
          aria-label={t("confirmNumberSelection")}
        >
          {isChecking ? (
            <span
              className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
              aria-hidden="true"
            />
          ) : (
            t("pick")
          )}
        </button>
      </div>

      {/* Feedback */}
      <div id="number-input-feedback" aria-live="polite">
        {isChecking && (
          <p className="text-sm" style={{ color: "var(--color-muted-foreground)" }}>
            {t("checkingAvailability")}
          </p>
        )}
        {!isChecking && checkResult === "available" && (
          <p className="flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--color-success)" }}>
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {parsedValue} {t("numberAvailable")}
          </p>
        )}
        {!isChecking && checkResult === "taken" && (
          <p className="flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--color-destructive)" }}>
            <X className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {parsedValue} {t("numberTaken")}
          </p>
        )}
        {!isChecking && checkResult === "error" && (
          <p className="flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--color-warning)" }}>
            <TriangleAlert className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {t("checkFailed")}
          </p>
        )}
        {!inRange && value.length > 0 && (
          <p className="text-sm" style={{ color: "var(--color-destructive)" }}>
            {t("mustBeBetween").replace("{min}", String(minNumber)).replace("{max}", String(maxNumber))}
          </p>
        )}
      </div>
    </div>
  );
}
