"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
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

  // Tab title follows the language toggle (server metadata stays static
  // for the CDN shells, so it cannot read the locale cookie).
  const pathname = usePathname();
  useEffect(() => {
    const titles: Record<string, [string, string]> = {
      "/": ["Luke App: Pick a number, wait for the draw", "Luke App: Pilih nomor, tunggu undiannya"],
      "/rooms": ["Rooms: Luke App", "Room: Luke App"],
      "/rooms/create": ["Create room: Luke App", "Buat room: Luke App"],
      "/rooms/history": ["Draw history: Luke App", "Riwayat undian: Luke App"],
      "/chat": ["Chat: Luke App", "Obrolan: Luke App"],
      "/profile": ["Profile: Luke App", "Profil: Luke App"],
      "/login": ["Sign in: Luke App", "Masuk: Luke App"],
      "/register": ["Sign up: Luke App", "Daftar: Luke App"],
      "/terms": ["Terms of Service: Luke App", "Ketentuan Layanan: Luke App"],
      "/privacy": ["Privacy Policy: Luke App", "Kebijakan Privasi: Luke App"],
    };
    const pair = pathname ? titles[pathname] : undefined;
    if (pair) document.title = language === "id" ? pair[1] : pair[0];
  }, [language, pathname]);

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
