import { en, type TranslationKey } from "./en";
import { hi } from "./hi";
import { kn } from "./kn";

export type { TranslationKey };
export const messages = { en, hi, kn } as const;

export type Locale = keyof typeof messages;

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "hi" || value === "kn";
}

export function t(
  key: TranslationKey,
  locale: Locale = "en",
  vars?: Record<string, string | number>
): string {
  let text: string = messages[locale]?.[key] ?? messages.en[key];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}
