import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldWarning, Warning } from "@phosphor-icons/react/dist/ssr";

export function HeroSection() {
  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-7">
          <h1 className="heading-1 cs-hero-title max-w-[680px]">
            Your loved ones deserve protection
            <br className="hidden sm:inline" /> from AI voice impersonation.
          </h1>

          <p className="body-3 max-w-[680px] text-[var(--text-secondary)]">
            Verify suspicious requests, analyze scam signals, and prepare your
            <br className="hidden sm:inline" /> family for the next generation of digital threats.
          </p>

          <div className="pt-2">
            <Link
              href="/register"
              className="button-md cs-glass-btn-primary inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 py-2"
            >
              <span>Protect my family</span>
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </Link>
          </div>

          <p className="caption-2 max-w-[680px] text-[var(--text-muted)]">
            Built with deterministic 10 signal rule scoring, Argon2id authentication, and
            independent callback checklists.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="cs-card-elevated rounded-3xl p-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-card)] p-4">
                <div className="flex items-center gap-3">
                  <ShieldWarning
                    size={22}
                    weight="fill"
                    className="text-[var(--accent-rose)]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="title-4 text-[var(--text-primary)]">Sample transcript review</p>
                    <p className="caption-5 text-[var(--text-muted)]">
                      Deterministic heuristic preview
                    </p>
                  </div>
                </div>
                <span className="font-mono-data caption-3 inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--border-rose)] bg-[var(--badge-crit-bg)] px-3 py-1 text-[var(--accent-rose)]">
                  <ShieldWarning size={14} weight="bold" aria-hidden="true" />
                  <span>84 / 100</span>
                </span>
              </div>

              <div className="rounded-lg border border-[var(--surface-border)] bg-[var(--surface-card)] p-4">
                <p className="caption-3 flex items-center gap-2 text-[var(--accent-rose)]">
                  <Warning size={14} weight="bold" aria-hidden="true" />
                  <span>Critical indicators (75 to 100)</span>
                </p>
                <p className="body-6 mt-2 text-[var(--text-secondary)]">
                  Caller claims a car accident, forbids telling parents, and asks for a wire
                  transfer and passcode right now.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-caution)] p-4">
                <p className="caption-3 text-[var(--accent-teal)]">Recommended next step</p>
                <p className="body-6 text-[var(--text-secondary)]">
                  Hang up immediately. Call your relative back using the trusted number saved in
                  your Family Network.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
