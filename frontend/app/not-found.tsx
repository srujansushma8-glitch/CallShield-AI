import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldWarning } from "@phosphor-icons/react/dist/ssr";

export default function NotFoundPage() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center px-4 py-12 text-[var(--text-primary)]"
    >
      <div className="cs-card max-w-md space-y-6 rounded-2xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] text-[var(--accent-primary-hover)]">
          <ShieldWarning size={26} weight="fill" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p className="font-mono-data caption-3 text-[var(--text-muted)]">Error 404</p>
          <h1 className="heading-4 text-[var(--text-primary)]">Page not found</h1>
          <p className="body-6 text-[var(--text-secondary)]">
            The page you requested does not exist or may have moved. Return safely to the home page
            or your workspace.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="button-sm cs-glass-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2"
          >
            <ArrowLeft size={16} weight="bold" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
          <Link
            href="/dashboard"
            className="button-sm cs-glass-btn-primary inline-flex min-h-[40px] items-center rounded-lg px-3 py-2"
          >
            Open workspace
          </Link>
        </div>
      </div>
    </main>
  );
}
