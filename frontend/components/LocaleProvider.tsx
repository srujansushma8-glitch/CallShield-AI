"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isLocale, messages, t as translate, type Locale, type TranslationKey } from "@/lib/i18n";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  availableLocales: { value: Locale; labelKey: TranslationKey }[];
}

const STORAGE_KEY = "callshield_locale";

const AVAILABLE_LOCALES: { value: Locale; labelKey: TranslationKey }[] = [
  { value: "en", labelKey: "languageEnglish" },
  { value: "hi", labelKey: "languageHindi" },
  { value: "kn", labelKey: "languageKannada" },
];

const defaultContext: LocaleContextValue = {
  locale: "en",
  setLocale: () => undefined,
  t: (key, vars) => translate(key, "en", vars),
  availableLocales: AVAILABLE_LOCALES,
};

const LocaleContext = createContext<LocaleContextValue>(defaultContext);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored) && stored !== "en") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate saved preference after mount to avoid SSR mismatch
      setLocaleState(stored);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = "ltr";
    window.localStorage.setItem(STORAGE_KEY, locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (isLocale(next)) {
      setLocaleState(next);
    }
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => translate(key, locale, vars),
      availableLocales: AVAILABLE_LOCALES,
    }),
    [locale, setLocale]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

export { STORAGE_KEY as LOCALE_STORAGE_KEY };

// Re-export the message catalogue for consumers that need raw access.
export { messages };
