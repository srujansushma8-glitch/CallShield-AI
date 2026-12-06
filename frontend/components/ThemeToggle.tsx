"use client";

import React, { useSyncExternalStore } from "react";
import { useTheme } from "@/components/ThemeProvider";

const emptySubscribe = () => () => {};

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDark = mounted ? theme === "dark" : true;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      onClick={toggleTheme}
      className={`group relative inline-flex h-11 w-[78px] shrink-0 cursor-pointer items-center rounded-full border p-1 transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-3 focus-visible:outline-offset-2 ${
        isDark
          ? "border-[#475569] bg-gradient-to-r from-[#0F172A] to-[#1E293B]"
          : "border-[#0D9488] bg-gradient-to-r from-[#14B8A6] to-[#2DD4BF]"
      } ${className}`}
    >
      {/* Track ambient icons (purely decorative) */}
      <span
        aria-hidden="true"
        className="pointer-events-none flex w-full items-center justify-between px-1.5"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          className={`transition-opacity duration-300 ${isDark ? "opacity-55 text-[#FDE68A]" : "opacity-0"}`}
        >
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <path
            d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          className={`transition-opacity duration-300 ${isDark ? "opacity-0" : "opacity-80 text-[#0F172A]"}`}
        >
          <path
            d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
            fill="currentColor"
          />
        </svg>
      </span>

      {/* Glossy sliding bubble knob */}
      <span
        aria-hidden="true"
        style={{ transform: isDark ? "translateX(34px)" : "translateX(0px)" }}
        className={`absolute left-1 top-1 flex h-9 w-9 items-center justify-center rounded-full border transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDark
            ? "border-[#93C5FD]/60 bg-gradient-to-br from-[#334155]/90 via-[#1E293B]/95 to-[#0F172A] shadow-[inset_0_1px_2px_rgba(255,255,255,0.45),0_2px_6px_rgba(0,0,0,0.5)]"
            : "border-white/85 bg-gradient-to-br from-white/95 via-[#ECFEFF]/90 to-[#CCFBF1]/95 shadow-[inset_0_2px_3px_rgba(255,255,255,0.95),0_2px_8px_rgba(15,23,42,0.2)]"
        }`}
      >
        {/* Inner thin-film specular highlight */}
        <span className="pointer-events-none absolute left-1.5 top-1 h-2.5 w-4 rounded-full bg-white/45 blur-[0.5px]" />

        {isDark ? (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            className="relative text-[#E2E8F0]"
          >
            <path
              d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              fill="currentColor"
            />
            <circle cx="17" cy="6" r="1" fill="#FDE68A" />
            <circle cx="20" cy="9" r="0.8" fill="#BAE6FD" />
          </svg>
        ) : (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            className="relative text-[#D97706]"
          >
            <circle cx="12" cy="12" r="5" fill="#F59E0B" />
            <path
              d="M12 2.5v2M12 19.5v2M5.28 5.28l1.42 1.42M17.3 17.3l1.42 1.42M2.5 12h2M19.5 12h2M5.28 18.72l1.42-1.42M17.3 6.7l1.42-1.42"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
    </button>
  );
}
