import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react/dist/ssr";

export default function TermsPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#000000] px-4 py-12 text-[#FFFFFF] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <Link
          href="/"
          className="button-sm cs-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          <span>Back to home</span>
        </Link>

        <article className="cs-card space-y-6 rounded-2xl p-8">
          <div className="flex items-center gap-3">
            <ShieldCheck size={28} weight="fill" className="text-[#14B8A6]" aria-hidden="true" />
            <h1 className="heading-4 text-[#FFFFFF]">Terms of use</h1>
          </div>

          <section className="space-y-2">
            <h2 className="title-2 text-[#FFFFFF]">Decision support, not a guarantee</h2>
            <p className="body-6 text-[#D4D4D8]">
              CALLSHIELD AI provides deterministic heuristic scam analysis, family verification
              workflows, and educational drills. Risk scores do not represent mathematical fraud
              probabilities, and no software can guarantee fraud prevention.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="title-2 text-[#FFFFFF]">Independent verification responsibility</h2>
            <p className="body-6 text-[#D4D4D8]">
              A familiar voice, clean audio metadata, or passing a safe phrase check does not prove
              a speaker is authentic. Always confirm financial or emergency requests by calling back
              on a previously trusted phone number.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="title-2 text-[#FFFFFF]">Lawful and authorized use</h2>
            <p className="body-6 text-[#D4D4D8]">
              Only upload audio recordings or transcripts you are lawfully permitted to analyze for
              personal or organizational safety review.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
