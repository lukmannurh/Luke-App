"use client";

import React, { createContext, useContext, useState } from "react";
import { dictionaries, Language, DictionaryKey } from "@/lib/i18n/dictionaries";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: DictionaryKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({
  children,
  initialLanguage = "en",
}: {
  children: React.ReactNode;
  initialLanguage?: Language;
}) {
  // Read locale cookie client-side so the root layout stays static (CDN).
  const [language, setLangState] = useState<Language>(() => {
    if (typeof document === "undefined") return initialLanguage;
    return document.cookie.includes("NEXT_LOCALE=id") ? "id" : initialLanguage;
  });

  const setLanguage = (lang: Language) => {
    setLangState(lang);
    // Set cookie for 1 year
    document.cookie = `NEXT_LOCALE=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  };

  const t = (key: DictionaryKey): string => {
    return dictionaries[language][key] || dictionaries.en[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useTranslation must be used within a LanguageProvider");
  }
  return context;
}
