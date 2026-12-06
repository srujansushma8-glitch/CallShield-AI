"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { List, ShieldCheck, X } from "@phosphor-icons/react";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV_LINKS = [
  { href: "#benefits", label: "Benefits" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#faq", label: "Questions" },
  { href: "/login", label: "Sign in" },
];

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const firstMenuLinkRef = React.useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) {
      firstMenuLinkRef.current?.focus();
    }
  }, [menuOpen]);

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-4 z-40 flex justify-center px-4">
        <header className="pointer-events-auto flex w-full max-w-4xl items-center justify-between gap-2 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-nav-glass)] p-2 backdrop-blur-md">
          <Link
            href="/"
            className="flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2 text-[var(--text-primary)] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-interactive)] active:scale-[0.98]"
          >
            <ShieldCheck
              size={22}
              weight="fill"
              className="text-[var(--accent-primary-hover)]"
              aria-hidden="true"
            />
            <span className="title-4 tracking-tight text-[var(--text-primary)]">CALLSHIELD AI</span>
          </Link>

          <nav aria-label="Landing Navigation" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="button-sm inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 text-[var(--text-secondary)] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-interactive)] hover:text-[var(--text-primary)] active:scale-[0.98]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/register"
              className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-4 py-2"
            >
              Protect my family
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            <button
              ref={toggleBtnRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-landing-menu"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] text-[var(--text-primary)] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-elevated)] active:scale-[0.98] md:hidden"
            >
              <List
                size={20}
                weight="bold"
                aria-hidden="true"
                className={`absolute transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? "rotate-90 scale-75 opacity-0" : "rotate-0 scale-100 opacity-100"
                }`}
              />
              <X
                size={20}
                weight="bold"
                aria-hidden="true"
                className={`absolute transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-75 opacity-0"
                }`}
              />
            </button>
          </div>
        </header>
      </div>

      {/* Full-height Mobile Menu Panel */}
      <div
        id="mobile-landing-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation"
        aria-hidden={!menuOpen}
        hidden={!menuOpen}
        className={`fixed inset-0 z-30 flex flex-col justify-between bg-[var(--surface-drawer)] px-6 pb-8 pt-24 backdrop-blur-xl transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden ${
          menuOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <nav aria-label="Mobile Landing Navigation" className="flex flex-col gap-3">
          {[...NAV_LINKS, { href: "/register", label: "Protect my family" }].map((item, idx) => {
            const delayMs = Math.min(360, idx * 60);
            return (
              <Link
                key={item.href}
                ref={idx === 0 ? firstMenuLinkRef : undefined}
                href={item.href}
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => setMenuOpen(false)}
                style={{ transitionDelay: menuOpen ? `${delayMs}ms` : "0ms" }}
                className={`heading-5 flex min-h-[48px] items-center rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] px-4 py-3 text-[var(--text-primary)] transition-[transform,opacity,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-interactive)] ${
                  menuOpen ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <p className="caption-2 text-[var(--text-muted)]">Trust the person, not just the voice.</p>
      </div>
    </>
  );
}
