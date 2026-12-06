import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react/dist/ssr";

export default function TermsPage() {
  return (
    <main id="main-content" className="min-h-screen px-4 py-12 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <Link
          href="/"
          className="button-sm cs-glass-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          <span>Back to home</span>
        </Link>

        <article className="cs-card space-y-6 rounded-2xl p-8">
          <div className="flex items-center gap-3">
            <ShieldCheck
              size={28}
              weight="fill"
              className="text-[var(--accent-teal)]"
              aria-hidden="true"
            />
            <h1 className="heading-4 text-[var(--text-primary)]">Terms of use</h1>
          </div>

          <section className="space-y-2">
            <h2 className="title-2 text-[var(--text-primary)]">
              Decision support, not a guarantee
            </h2>
            <p className="body-6 text-[var(--text-secondary)]">
              CALLSHIELD AI provides deterministic heuristic scam analysis, family verification
              workflows, and educational drills. Risk scores do not represent mathematical fraud
              probabilities, and no software can guarantee fraud prevention.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="title-2 text-[var(--text-primary)]">
              Independent verification responsibility
            </h2>
            <p className="body-6 text-[var(--text-secondary)]">
              A familiar voice, clean audio metadata, or passing a safe phrase check does not prove
              a speaker is authentic. Always confirm financial or emergency requests by calling back
              on a previously trusted phone number.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="title-2 text-[var(--text-primary)]">Lawful and authorized use</h2>
            <p className="body-6 text-[var(--text-secondary)]">
              Only upload audio recordings or transcripts you are lawfully permitted to analyze for
              personal or organizational safety review.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
