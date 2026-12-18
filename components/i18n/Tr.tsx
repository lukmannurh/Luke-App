"use client";

import { useTranslation } from "@/components/i18n/LanguageContext";
import type { DictionaryKey } from "@/lib/i18n/dictionaries";

/** Translated text for server-rendered pages: follows the language toggle. */
export function Tr({ k, vars }: { k: DictionaryKey; vars?: Record<string, string | number> }) {
  const { t } = useTranslation();
  let text = t(k);
  if (vars) for (const [name, value] of Object.entries(vars)) text = text.replace(`{${name}}`, String(value));
  return <>{text}</>;
}
