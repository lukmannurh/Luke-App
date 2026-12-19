"use client";
import { useTranslation } from "@/components/i18n/LanguageContext";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="font-display text-3xl">{t("errorTitle")}</h1>
      <p className="text-sm font-medium text-muted-foreground">
        {t("errorDesc")}
      </p>
      <button
        onClick={reset}
        className="brutal-press min-h-[48px] rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground"
      >
        {t("tryAgain")}
      </button>
    </main>
  );
}
