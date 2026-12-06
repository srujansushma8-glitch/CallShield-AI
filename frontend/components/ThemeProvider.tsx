"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "callshield_theme";

export function readStoredTheme(): Theme | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === "light" || raw === "dark" ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredTheme(theme: Theme): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage unavailability (private browsing, sandboxed iframes)
  }
}

export function resolvePreferredTheme(): Theme {
  const stored = readStoredTheme();
  if (stored) return stored;
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "light" || attr === "dark") return attr;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

export function applyThemeToDocument(theme: Theme): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.colorScheme = theme;
}

interface ThemeContextValue {
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => resolvePreferredTheme());

  useEffect(() => {
    const resolved = resolvePreferredTheme();
    applyThemeToDocument(resolved);
    if (resolved !== theme) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync client-resolved theme on mount
      setThemeState(resolved);
    }

    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (event: MediaQueryListEvent) => {
      if (readStoredTheme() !== null) return;
      const next: Theme = event.matches ? "light" : "dark";
      applyThemeToDocument(next);
      setThemeState(next);
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTheme = useCallback((next: Theme) => {
    applyThemeToDocument(next);
    writeStoredTheme(next);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      applyThemeToDocument(next);
      writeStoredTheme(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const [standaloneTheme, setStandaloneTheme] = useState<Theme>(() => resolvePreferredTheme());

  useEffect(() => {
    if (ctx) return;
    const resolved = resolvePreferredTheme();
    applyThemeToDocument(resolved);
    if (resolved !== standaloneTheme) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync standalone hook fallback
      setStandaloneTheme(resolved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);

  const setStandalone = useCallback((next: Theme) => {
    applyThemeToDocument(next);
    writeStoredTheme(next);
    setStandaloneTheme(next);
  }, []);

  const toggleStandalone = useCallback(() => {
    setStandaloneTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      applyThemeToDocument(next);
      writeStoredTheme(next);
      return next;
    });
  }, []);

  if (ctx) return ctx;
  return { theme: standaloneTheme, setTheme: setStandalone, toggleTheme: toggleStandalone };
}
