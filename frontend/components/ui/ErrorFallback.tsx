"use client";

import React from "react";
import Link from "next/link";
import { ArrowsClockwise, House, WarningCircle } from "@phosphor-icons/react";

interface ErrorFallbackProps {
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
  onRetry?: () => void;
}

/**
 * Accessible runtime error boundary view allowing recovery without leaking internals.
 */
export function ErrorFallback({
  title = "Something went wrong",
  description = "An unexpected error occurred while rendering this view. Retry safely or return to a safe page.",
  homeHref = "/",
  homeLabel = "Back to home",
  onRetry,
}: ErrorFallbackProps) {
  return (
    <section
      role="alert"
      aria-label={title}
      className="cs-card mx-auto my-8 max-w-lg space-y-5 rounded-2xl p-8 text-center"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] text-[var(--alert-error-text)]">
        <WarningCircle size={26} weight="bold" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <h1 className="heading-5 text-[var(--text-primary)]">{title}</h1>
        <p className="body-6 text-[var(--text-secondary)]">{description}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2"
          >
            <ArrowsClockwise size={18} weight="bold" aria-hidden="true" />
            <span>Try again</span>
          </button>
        )}
        <Link
          href={homeHref}
          className="button-sm cs-glass-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2"
        >
          <House size={18} weight="bold" aria-hidden="true" />
          <span>{homeLabel}</span>
        </Link>
      </div>
    </section>
  );
}
