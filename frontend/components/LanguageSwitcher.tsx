"use client";

import React from "react";
import { Translate } from "@phosphor-icons/react";
import { useLocale } from "@/components/LocaleProvider";
import type { Locale } from "@/lib/i18n";

interface LanguageSwitcherProps {
  idPrefix: string;
  className?: string;
}

export function LanguageSwitcher({ idPrefix, className }: LanguageSwitcherProps) {
  const { locale, setLocale, t, availableLocales } = useLocale();
  const selectId = `${idPrefix}-language-switcher`;

  return (
    <div className={className ?? "space-y-1"}>
      <label htmlFor={selectId} className="body-4 flex items-center gap-2 text-[#FFFFFF]">
        <Translate size={16} weight="bold" aria-hidden="true" className="text-[#A1A1AA]" />
        <span>{t("languageLabel")}</span>
      </label>
      <select
        id={selectId}
        value={locale}
        onChange={(event) => setLocale(event.target.value as Locale)}
        className="cs-input body-4 min-h-[40px] w-full rounded-lg border border-[#313131] bg-[#1F1F1F] px-3 py-2 text-[#FFFFFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
      >
        {availableLocales.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.labelKey)}
          </option>
        ))}
      </select>
    </div>
  );
}
