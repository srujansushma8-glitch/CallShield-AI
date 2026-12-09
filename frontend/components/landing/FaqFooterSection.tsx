import React from "react";
import Link from "next/link";
import { ArrowRight, CaretDown } from "@phosphor-icons/react/dist/ssr";
import { RevealSection } from "@/components/MotionPrimitives";
import { FAQS } from "./landingData";

export function FaqSection() {
  return (
    <section id="faq" className="px-4 py-16 sm:px-6 lg:py-20">
      <RevealSection className="mx-auto max-w-4xl space-y-8">
        <div className="max-w-[680px] space-y-3">
          <p className="caption-3 uppercase tracking-wider text-[var(--accent-link)]">
            Frequently asked questions
          </p>
          <h2 className="heading-3 text-[var(--text-primary)]">
            Plain answers about how protection works
          </h2>
        </div>

        <div className="space-y-4">
          {FAQS.map((item) => (
            <details
              key={item.q}
              className="cs-card group rounded-2xl p-6 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--surface-border-strong)]"
            >
              <summary className="title-3 flex cursor-pointer list-none items-center justify-between gap-4 text-[var(--text-primary)]">
                <span>{item.q}</span>
                <CaretDown
                  size={18}
                  weight="bold"
                  aria-hidden="true"
                  className="shrink-0 text-[var(--text-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-open:rotate-180"
                />
              </summary>
              <p className="body-6 mt-4 text-[var(--text-secondary)]">{item.a}</p>
            </details>
          ))}
        </div>
      </RevealSection>
    </section>
  );
}

export function FinalCtaSection() {
  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <RevealSection className="mx-auto max-w-4xl">
        <div className="cs-card-elevated space-y-6 rounded-3xl p-8 text-center sm:p-12">
          <h2 className="heading-3 mx-auto max-w-[680px] text-[var(--text-primary)]">
            Set up your family verification protocol today
          </h2>
          <p className="body-3 mx-auto max-w-[680px] text-[var(--text-secondary)]">
            Create your workspace in under two minutes with no credit card required. Invite family
            members, add trusted callback numbers, and practice your first drill together.
          </p>
          <div className="flex justify-center pt-2">
            <Link
              href="/register"
              className="button-md cs-glass-btn-primary inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 py-2"
            >
              <span>Protect my family</span>
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </RevealSection>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="relative z-10 px-4 py-12 sm:px-6">
      <div className="cs-card mx-auto flex max-w-6xl flex-col justify-between gap-6 rounded-2xl p-8 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <p className="title-3 text-[var(--text-primary)]">CALLSHIELD AI</p>
          <p className="caption-2 text-[var(--text-muted)]">
            Trust the person, not just the voice. Uses strictly essential session cookies for sign
            in security.
          </p>
        </div>
        <nav aria-label="Footer Navigation" className="flex flex-wrap gap-6">
          <Link
            href="/privacy"
            className="body-5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Privacy policy
          </Link>
          <Link
            href="/terms"
            className="body-5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Terms of use
          </Link>
          <Link
            href="/login"
            className="body-5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Sign in
          </Link>
          <Link href="/register" className="body-5 text-[var(--accent-link)] hover:underline">
            Create account
          </Link>
        </nav>
      </div>
    </footer>
  );
}
