"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChartBar,
  ClockCountdown,
  Fingerprint,
  GraduationCap,
  Key,
  List,
  ShieldCheck,
  ShieldWarning,
  SignOut,
  UsersThree,
  Waveform,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "@/hooks/useAuth";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { TranslationKey } from "@/lib/i18n";

const NAV_ITEMS: { href: string; labelKey: TranslationKey; icon: typeof ChartBar }[] = [
  { href: "/dashboard", labelKey: "navIntelligence", icon: ChartBar },
  { href: "/dashboard/analyzer", labelKey: "navAnalyzer", icon: ShieldWarning },
  { href: "/dashboard/safe-word", labelKey: "navSafeWord", icon: Key },
  { href: "/dashboard/proof-of-person", labelKey: "navProofOfPerson", icon: Fingerprint },
  { href: "/dashboard/approvals", labelKey: "navApprovals", icon: ClockCountdown },
  { href: "/dashboard/voice-lab", labelKey: "navVoiceLab", icon: Waveform },
  { href: "/dashboard/drills", labelKey: "navDrills", icon: GraduationCap },
  { href: "/dashboard/family", labelKey: "navFamily", icon: UsersThree },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { t } = useLocale();
  const [mobileOpen, setMobileOpen] = useState(false);
  const openDrawerBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const closeDrawerBtnRef = React.useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
        openDrawerBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (mobileOpen) {
      closeDrawerBtnRef.current?.focus();
    }
  }, [mobileOpen]);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  if (loading) {
    return (
      <div
        role="status"
        className="min-h-screen p-4 sm:p-6 lg:p-8"
        aria-busy="true"
        aria-label={t("loadingWorkspace")}
      >
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-12">
          <div className="cs-skeleton hidden h-96 rounded-2xl lg:col-span-3 lg:block" />
          <div className="space-y-6 lg:col-span-9">
            <div className="cs-skeleton h-16 rounded-2xl" />
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="cs-skeleton h-24 rounded-2xl" />
              <div className="cs-skeleton h-24 rounded-2xl" />
              <div className="cs-skeleton h-24 rounded-2xl" />
            </div>
            <div className="cs-skeleton h-64 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="relative min-h-screen text-[var(--text-primary)]">
      <div className="relative z-10 mx-auto flex max-w-7xl flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:p-8">
        {/* Desktop Sidebar Card (full border, zero single-sided borders) */}
        <aside
          aria-label={t("primaryNavLabel")}
          className="cs-card hidden w-72 shrink-0 flex-col justify-between self-start rounded-3xl p-4 lg:sticky lg:top-8 lg:flex"
        >
          <div className="space-y-6">
            <Link
              href="/"
              className="flex items-center gap-3 rounded-lg bg-[var(--surface-elevated)] p-3 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-interactive)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-interactive)] text-[var(--accent-primary-hover)]">
                <ShieldCheck size={24} weight="fill" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="title-3 truncate text-[var(--text-primary)]">{t("brandName")}</p>
                <p className="caption-5 truncate text-[var(--text-muted)]">{t("appTagline")}</p>
              </div>
            </Link>

            <nav aria-label={t("primaryNavLabel")} className="space-y-2">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`title-3 flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 transition-[background-color,color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                      active
                        ? "border border-[var(--accent-primary-hover)] bg-[var(--surface-interactive)] text-[var(--text-primary)]"
                        : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-interactive)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon
                      size={20}
                      weight={active ? "fill" : "regular"}
                      className={
                        active ? "text-[var(--accent-primary-hover)]" : "text-[var(--text-muted)]"
                      }
                      aria-hidden="true"
                    />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="mt-8 space-y-3">
            <div className="rounded-lg border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-3">
              <p className="body-4 truncate text-[var(--text-primary)]">{user.full_name}</p>
              <p className="caption-5 truncate text-[var(--text-muted)]">{user.email}</p>
            </div>
            <LanguageSwitcher idPrefix="desktop" />
            <Link
              href="/"
              className="button-sm cs-glass-btn-secondary flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2"
            >
              <ArrowLeft size={16} weight="bold" aria-hidden="true" />
              <span>{t("publicHome")}</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="button-sm cs-btn-secondary flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 hover:border-[var(--border-rose)] hover:text-[var(--accent-rose)]"
            >
              <SignOut size={16} weight="bold" aria-hidden="true" />
              <span>{t("signOut")}</span>
            </button>
          </div>
        </aside>

        {/* Full-height Mobile Drawer */}
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("workspaceNavLabel")}
          aria-hidden={!mobileOpen}
          hidden={!mobileOpen}
          className={`fixed inset-0 z-50 flex flex-col justify-between bg-[var(--surface-drawer)] p-6 backdrop-blur-xl transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden ${
            mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  size={24}
                  weight="fill"
                  className="text-[var(--accent-primary-hover)]"
                  aria-hidden="true"
                />
                <span className="title-2 text-[var(--text-primary)]">{t("brandName")}</span>
              </div>
              <button
                ref={closeDrawerBtnRef}
                type="button"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => {
                  setMobileOpen(false);
                  openDrawerBtnRef.current?.focus();
                }}
                aria-label={t("closeNav")}
                className="flex h-12 w-12 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-card)] text-[var(--text-primary)]"
              >
                <X size={20} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label={t("mobileNavLabel")} className="space-y-2">
              {NAV_ITEMS.map((item, idx) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                const delayMs = Math.min(360, idx * 60);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    style={{ transitionDelay: mobileOpen ? `${delayMs}ms` : "0ms" }}
                    className={`title-2 flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-3 transition-[transform,opacity,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      active
                        ? "border-[var(--accent-primary-hover)] bg-[var(--surface-interactive)] text-[var(--text-primary)]"
                        : "border-[var(--surface-border)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                    } ${mobileOpen ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
                  >
                    <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden="true" />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </nav>

            <div className={mobileOpen ? "" : "hidden"}>
              <LanguageSwitcher idPrefix="mobile" />
            </div>
          </div>

          <div className="space-y-3">
            <Link
              href="/"
              tabIndex={mobileOpen ? 0 : -1}
              onClick={() => setMobileOpen(false)}
              className="button-md cs-glass-btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2"
            >
              <ArrowLeft size={18} weight="bold" aria-hidden="true" />
              <span>{t("publicHome")}</span>
            </Link>
            <button
              type="button"
              tabIndex={mobileOpen ? 0 : -1}
              onClick={handleLogout}
              className="button-md cs-btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2"
            >
              <SignOut size={18} weight="bold" aria-hidden="true" />
              <span>{t("signOut")}</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Column */}
        <div className="min-w-0 flex-1 space-y-6">
          <header className="cs-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-4">
            <div className="flex items-center gap-3">
              <button
                ref={openDrawerBtnRef}
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-expanded={mobileOpen}
                aria-label={t("openNav")}
                className="flex h-12 w-12 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] text-[var(--text-primary)] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-elevated)] lg:hidden"
              >
                <List size={20} weight="bold" aria-hidden="true" />
              </button>
              <div>
                <p className="title-4 text-[var(--text-primary)]">{t("familyWorkspaceTitle")}</p>
                <p className="caption-5 text-[var(--text-muted)]">
                  {t("signedInAs", { name: user.full_name })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <ThemeToggle />
              <Link
                href="/dashboard/analyzer"
                className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2"
              >
                <ShieldWarning size={18} weight="bold" aria-hidden="true" />
                <span>{t("analyzeMessage")}</span>
              </Link>
            </div>
          </header>

          <main id="main-content" className="min-w-0 space-y-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
