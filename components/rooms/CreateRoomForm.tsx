"use client";

import { useEffect, useState } from "react";
import { useMounted } from "@/lib/hooks/useMounted";
import { deviceFingerprint } from "@/lib/device-fingerprint";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { z } from "zod";
import { CircleCheck, Clock, Coins } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";

/**
 * Duration options for the deadline dropdown.
 * Value is in minutes, label is user-facing.
 */
const DURATION_OPTIONS = [
  { value: 5 },
  { value: 15 },
  { value: 30 },
  { value: 45 },
  { value: 60 },
  { value: 120 },
  { value: 180 },
  { value: 240 },
  { value: 300 },
  { value: 360 },
  { value: 420 },
  { value: 480 },
  { value: 540 },
  { value: 600 },
  { value: 660 },
  { value: 720 },
  { value: 780 },
  { value: 840 },
  { value: 900 },
  { value: 960 },
  { value: 1020 },
  { value: 1080 },
  { value: 1140 },
  { value: 1200 },
  { value: 1260 },
  { value: 1320 },
  { value: 1380 },
  { value: 1440 },
];

const formSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(100, "Title must be at most 100 characters").trim(),
  description: z.string().min(10, "Description must be at least 10 characters").max(500, "Description must be at most 500 characters").trim(),
  minNumber: z.coerce.number().int("Minimum number must be a whole number").min(1, "Minimum number is 1"),
  maxNumber: z.coerce.number().int("Maximum number must be a whole number").min(2, "Maximum number must be at least 2"),
  duration: z.coerce.number().int().min(5, "Pick a duration of at least 5 minutes"),
  totalWinners: z.coerce.number().int("Number of winners must be a whole number").min(1, "Must have at least 1 winner").max(50, "Maximum 50 winners allowed"),
  prizePool: z.coerce.number().int("Prize pool must be a whole number").min(0, "Prize pool cannot be negative").max(100000, "Prize pool is too large").default(0)
}).refine(data => data.maxNumber > data.minNumber, {
  message: "Maximum number must be greater than minimum number",
  path: ["maxNumber"]
}).refine(data => data.maxNumber - data.minNumber + 1 <= 999, {
  message: "Number range cannot exceed 999 numbers",
  path: ["maxNumber"]
}).refine(data => data.totalWinners <= data.maxNumber - data.minNumber + 1, {
  message: "Number of winners cannot exceed the total numbers in range",
  path: ["totalWinners"]
});

export function CreateRoomForm({ credits = 0 }: { credits?: number }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [success, setSuccess] = useState(false);
  // Submit stays disabled until hydration, so an early tap cannot trigger
  // a native form GET that throws away everything typed.
  const mounted = useMounted();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [claimExpiry, setClaimExpiry] = useState<string>("5");
  const [hostWhatsapp, setHostWhatsapp] = useState("");
  // Prefill from the number already saved on the account (Lukman/admin),
  // editable per room; nothing is set in Profile any more.
  useEffect(() => {
    fetch("/api/profile/whatsapp").then((r) => r.json())
      .then((d) => { if (d.whatsappNumber) setHostWhatsapp(d.whatsappNumber); }).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors({});
    setIsSubmitting(true);
    
    const formData = new FormData(e.currentTarget);
    const rawData = Object.fromEntries(formData.entries());
    
    // Parse numeric fields manually
    const payloadRaw = {
      ...rawData,
      minNumber: Number(rawData.minNumber),
      maxNumber: Number(rawData.maxNumber),
      totalWinners: Number(rawData.totalWinners),
      duration: Number(rawData.duration),
      prizePool: Number(rawData.prizePool || 0)
    };

    // Manual Zod Validation
    const validation = formSchema.safeParse(payloadRaw);
    if (!validation.success) {
      const formattedErrors: Record<string, string> = {};
      validation.error.issues.forEach(issue => {
        if (issue.path[0]) {
          formattedErrors[issue.path[0] as string] = issue.message;
        }
      });
      setErrors(formattedErrors);
      setIsSubmitting(false);
      return;
    }

    const data = validation.data;
    const deadlineDate = new Date(Date.now() + data.duration * 60 * 1000);

    const payload = {
      deviceFingerprint: await deviceFingerprint(),
      title: data.title,
      description: data.description,
      minNumber: data.minNumber,
      maxNumber: data.maxNumber,
      deadline: deadlineDate.toISOString(),
      totalWinners: data.totalWinners,
      prizePool: data.prizePool,
      claimExpiryMinutes: claimExpiry === "never" ? null : Number(claimExpiry),
      hostWhatsapp,
    };

    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        if (json.error?.message) {
          setErrors({ _root: json.error.message });
          toast.error(json.error.message);
        } else {
          setErrors({ _root: t("createRoomFailed") });
          toast.error(t("fixFormErrors"));
        }
      } else {
        setSuccess(true);
        toast.success(t("roomCreatedToast"));
        router.push(`/rooms/${json.id}`);
        router.refresh();
      }
    } catch {
      const msg = t("networkError");
      setErrors({ _root: msg });
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <div
        className="neo-card p-8 text-center"
        style={{ background: "#f0fdf4", boxShadow: "var(--shadow-neo-success)" }}
      >
        <CircleCheck className="mx-auto mb-3 h-12 w-12" strokeWidth={2.5} aria-hidden="true" style={{ color: "#16a34a" }} />
        <h2 className="text-xl font-black" style={{ fontFamily: "var(--font-display)" }}>
          {t("roomCreated")}
        </h2>
        <p style={{ color: "var(--color-muted-foreground)" }}>{t("openingRoom")}</p>
      </div>
    );
  }

  return (
    <form
      id="create-room-form"
      onSubmit={handleSubmit}
      noValidate
      className="space-y-6 "
      aria-label={t("createRoomAria")}
    >
      {errors._root && (
        <div
          className="neo-card p-4"
          style={{ borderColor: "var(--color-destructive)", boxShadow: "var(--shadow-neo-destructive)" }}
          role="alert"
        >
          <p className="font-bold text-sm" style={{ color: "var(--color-destructive)" }}>
            {errors._root}
          </p>
        </div>
      )}

      {/* Title */}
      <div className="space-y-1">
        <label htmlFor="title" className="block font-bold text-sm">
          {t("roomTitle")} <span aria-hidden="true">*</span>
        </label>
        <input
          id="title"
          name="title"
          type="text"
          placeholder={t("roomTitlePlaceholder")}
          className={`neo-input ${errors.title ? "neo-input-error" : ""}`}
          aria-describedby={errors.title ? "title-error" : undefined}
          aria-invalid={!!errors.title}
          required
        />
        {errors.title && (
          <p id="title-error" className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
            {errors.title}
          </p>
        )}
      </div>

      {/* Description */}
      <div className="space-y-1">
        <label htmlFor="description" className="block font-bold text-sm">
          {t("description")} <span aria-hidden="true">*</span>
        </label>
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById("description") as HTMLTextAreaElement | null;
            if (el) {
              el.value = claimExpiry === "never"
                ? t("standardRulesNoExpiry")
                : t("standardRulesExpiry").replace("{minutes}", claimExpiry);
              el.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }}
          className="brutal-press-sm min-h-[40px] rounded-lg bg-card px-3 text-sm font-bold"
        >
          {t("fillStandardRules")}
        </button>
        <textarea
          id="description"
          name="description"
          rows={3}
          placeholder={t("descriptionPlaceholder")}
          className={`neo-input resize-y ${errors.description ? "neo-input-error" : ""}`}
          style={{ minHeight: "80px" }}
          aria-describedby={errors.description ? "description-error" : undefined}
          aria-invalid={!!errors.description}
          required
        />
        {errors.description && (
          <p id="description-error" className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
            {errors.description}
          </p>
        )}
      </div>

      {/* Number range */}
      <fieldset className="space-y-2">
        <legend className="font-bold text-sm block mb-1">
          {t("numberRange")} <span aria-hidden="true">*</span>
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="minNumber" className="block text-sm font-medium">
              Min
            </label>
            <input
              id="minNumber"
              name="minNumber"
              type="number"
              defaultValue={1}
              className={`neo-input ${errors.minNumber ? "neo-input-error" : ""}`}
              aria-invalid={!!errors.minNumber}
              required
            />
            {errors.minNumber && (
              <p className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
                {errors.minNumber}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor="maxNumber" className="block text-sm font-medium">
              Max
            </label>
            <input
              id="maxNumber"
              name="maxNumber"
              type="number"
              max={999}
              defaultValue={100}
              className={`neo-input ${errors.maxNumber ? "neo-input-error" : ""}`}
              aria-invalid={!!errors.maxNumber}
              required
            />
            {errors.maxNumber && (
              <p className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
                {errors.maxNumber}
              </p>
            )}
          </div>
        </div>
      </fieldset>

      {/* Duration */}
      <div className="space-y-1">
        <label htmlFor="duration" className="block font-bold text-sm">
          {t("duration")} <span aria-hidden="true">*</span>
        </label>
        <select
          id="duration"
          name="duration"
          defaultValue={60}
          className={`neo-input ${errors.duration ? "neo-input-error" : ""}`}
          aria-describedby="duration-hint"
          aria-invalid={!!errors.duration}
          style={{ appearance: "none", cursor: "pointer" }}
          required
        >
          {DURATION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.value < 60 ? `${opt.value} ${t("minutes")}` : opt.value === 60 ? `1 ${t("hour")}` : `${opt.value / 60} ${t("hours")}`}
            </option>
          ))}
        </select>
        <p id="duration-hint" className="flex items-start gap-1.5 text-xs" style={{ color: "var(--color-muted-foreground)" }}>
          <Clock className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          <span>
            {t("durationHint")}
          </span>
        </p>
        {errors.duration && (
          <p className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
            {errors.duration}
          </p>
        )}
      </div>

      {/* Total winners */}
      <div className="space-y-1">
        <label htmlFor="totalWinners" className="block font-bold text-sm">
          {t("numberOfWinners")} <span aria-hidden="true">*</span>
        </label>
        <input
          id="totalWinners"
          name="totalWinners"
          type="number"
          defaultValue={1}
          className={`neo-input ${errors.totalWinners ? "neo-input-error" : ""}`}
          aria-describedby="winners-hint"
          aria-invalid={!!errors.totalWinners}
          required
        />
        <p id="winners-hint" className="text-xs" style={{ color: "var(--color-muted-foreground)" }}>
          {t("winnersHint")}
        </p>
        {errors.totalWinners && (
          <p className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
            {errors.totalWinners}
          </p>
        )}
      </div>

      {/* {t("prizePoolOptional")} */}
      <div className="space-y-1">
        <label htmlFor="prizePool" className="block font-bold text-sm">
          {t("prizePoolOptional")}
        </label>
        <input
          id="prizePool"
          name="prizePool"
          type="number"
          min={0}
          max={credits}
          defaultValue={0}
          className={`neo-input ${errors.prizePool ? "neo-input-error" : ""}`}
          aria-describedby="prize-hint"
          aria-invalid={!!errors.prizePool}
        />
        <p id="prize-hint" className="flex items-start gap-1.5 text-xs" style={{ color: "var(--color-muted-foreground)" }}>
          <Coins className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          <span>
            {t("yourCredits")}: {credits}. {t("prizePoolHint")}
          </span>
        </p>
        {errors.prizePool && (
          <p className="text-sm font-medium" style={{ color: "var(--color-destructive)" }}>
            {errors.prizePool}
          </p>
        )}
      </div>

      {/* Claim expiry choice */}
      <div className="space-y-1">
        <label htmlFor="claimExpiry" className="block font-bold text-sm">
          {t("claimExpiryLabel")} <span aria-hidden="true">*</span>
        </label>
        <select id="claimExpiry" value={claimExpiry} onChange={(e) => setClaimExpiry(e.target.value)}
          className="neo-input" style={{ appearance: "none", cursor: "pointer" }}>
          {[1, 3, 5, 10, 15, 30, 60].map((m) => (
            <option key={m} value={m}>{t("claimExpiryMinutes").replace("{minutes}", String(m))}</option>
          ))}
          <option value="never">{t("claimExpiryNever")}</option>
        </select>
        <p className="text-xs" style={{ color: "var(--color-muted-foreground)" }}>{t("claimExpiryHint")}</p>
      </div>

      {/* Host WhatsApp for this room */}
      <div className="space-y-1">
        <label htmlFor="hostWhatsapp" className="block font-bold text-sm">
          {t("hostWhatsappRoomLabel")}
        </label>
        <input id="hostWhatsapp" value={hostWhatsapp} onChange={(e) => setHostWhatsapp(e.target.value)}
          placeholder={t("whatsappPlaceholder")} inputMode="tel" autoComplete="tel" className="neo-input" />
        <p className="text-xs" style={{ color: "var(--color-muted-foreground)" }}>
          {t("hostWhatsappRoomHint")} {t("whatsappFormatHint")}
        </p>
      </div>

      {/* Submit */}
      <button
        type="submit"
        id="create-room-submit"
        disabled={!mounted || isSubmitting}
        className="neo-btn neo-btn-primary neo-btn-full neo-btn-lg"
        aria-busy={isSubmitting}
      >
        {!mounted ? (
          <>{t("loading")}</>
        ) : isSubmitting ? (
          <>
            <span
              className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
              aria-hidden="true"
            />
            {t("creating")}
          </>
        ) : (
          <>
            {t("createRoom")}
          </>
        )}
      </button>
    </form>
  );
}
