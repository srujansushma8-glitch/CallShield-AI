import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CaretDown,
  CheckCircle,
  GraduationCap,
  Key,
  LockKey,
  PhoneCall,
  ShieldCheck,
  ShieldWarning,
  UsersThree,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import { LandingNav } from "@/components/LandingNav";
import { RevealSection, TaglineReveal } from "@/components/MotionPrimitives";

const BENEFITS = [
  {
    title: "Spot pressure tactics in seconds",
    detail:
      "Paste any call transcript, text message, email, or payment request to highlight urgency, secrecy, and credential traps.",
  },
  {
    title: "Verify through shared family protocols",
    detail:
      "Use private Safe Word phrases and challenge questions stored only as keyed cryptographic hashes on the server.",
  },
  {
    title: "Practice realistic scenarios before a crisis",
    detail:
      "Walk parents, grandparents, students, and staff through interactive drills for voice clones, fake recruiters, and director fraud.",
  },
  {
    title: "Enforce calm independent callbacks",
    detail: "Keep trusted family phone numbers one click away so nobody has to guess under panic.",
  },
];

const FAQS = [
  {
    q: "Does CALLSHIELD AI prove whether a caller's voice is real or cloned?",
    a: "No. Neither CALLSHIELD AI nor any waveform can prove a speaker is genuine from voice tone or wording alone. The platform encourages you to hang up and verify identity through a previously saved phone number.",
  },
  {
    q: "How does the Scam Analyzer calculate its risk score?",
    a: "It runs deterministic rules across ten behavioral indicators including urgent payment demands, secrecy, threats, verification avoidance, and passcode requests. Each matched indicator shows the exact words that triggered it.",
  },
  {
    q: "Is our family Safe Word stored in plain text?",
    a: "Never. Safe phrases and challenge answers are salted and hashed with a server side HMAC key before storage, and repeated wrong guesses trigger automatic cooldown delays.",
  },
  {
    q: "What happens if an AI explanation provider is unavailable?",
    a: "The deterministic rule engine works completely on its own without external AI credentials. Optional AI second opinions never invent evidence or override rule findings.",
  },
  {
    q: "Who is CALLSHIELD AI designed for?",
    a: "It is built for elderly family members, parents, students, and small business teams who need clear guidance in plain language with high contrast controls.",
  },
  {
    q: "Is there any cost or credit card required to get started?",
    a: "No credit card is required. You can create a family protection account right away and delete or rotate your family credentials at any time.",
  },
];

export default function LandingPage() {
  return (
    <div className="relative min-h-screen text-[var(--text-primary)]">
      <LandingNav />

      <main id="main-content" className="relative z-10 pt-24">
        {/* 1. Hero (Layout Type A: Classic hero plus sections) */}
        <section className="px-4 py-16 sm:px-6 lg:py-24">
          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-7">
              <h1 className="heading-1 cs-hero-title max-w-[680px]">
                Your loved ones deserve protection
                <br className="hidden sm:inline" /> from AI voice impersonation.
              </h1>

              <p className="body-3 max-w-[680px] text-[var(--text-secondary)]">
                Verify suspicious requests, analyze scam signals, and prepare your
                <br className="hidden sm:inline" /> family for the next generation of digital
                threats.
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

            {/* Hero Visual: Product Preview Card */}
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
                        <p className="title-4 text-[var(--text-primary)]">
                          Sample transcript review
                        </p>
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

        {/* 2. Problem to Solution */}
        <section className="px-4 py-16 sm:px-6 lg:py-20">
          <RevealSection className="mx-auto max-w-6xl space-y-10">
            <div className="max-w-[680px] space-y-3">
              <p className="caption-3 uppercase tracking-wider text-[var(--accent-link)]">
                The emerging problem
              </p>
              <h2 className="heading-3 text-[var(--text-primary)]">
                Familiar voices are no longer reliable proof of identity
              </h2>
              <p className="body-3 text-[var(--text-secondary)]">
                Short audio clips from social media or voicemail can be cloned quickly.
                Impersonators combine familiar speech with panic and secrecy so targets act before
                checking.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <article className="cs-card rounded-2xl p-8">
                <div className="space-y-3">
                  <Warning
                    size={26}
                    weight="bold"
                    className="text-[var(--accent-amber)]"
                    aria-hidden="true"
                  />
                  <h3 className="title-2 text-[var(--text-primary)]">Manufactured urgency</h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Callers claim accidents, hospital bills, or legal warrants happening this minute
                    to prevent calm verification.
                  </p>
                </div>
              </article>

              <article className="cs-card rounded-2xl p-8">
                <div className="space-y-3">
                  <LockKey
                    size={26}
                    weight="bold"
                    className="text-[var(--accent-rose)]"
                    aria-hidden="true"
                  />
                  <h3 className="title-2 text-[var(--text-primary)]">Secrecy and isolation</h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Targets are told not to tell family or coworkers and asked not to call back on
                    regular saved numbers.
                  </p>
                </div>
              </article>

              <article className="cs-card rounded-2xl p-8">
                <div className="space-y-3">
                  <PhoneCall
                    size={26}
                    weight="bold"
                    className="text-[var(--accent-teal)]"
                    aria-hidden="true"
                  />
                  <h3 className="title-2 text-[var(--text-primary)]">Irreversible transfers</h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Requests steer victims toward gift cards, cryptocurrency ATMs, urgent wires, or
                    live verification codes.
                  </p>
                </div>
              </article>
            </div>
          </RevealSection>
        </section>

        {/* 3. Benefits */}
        <section id="benefits" className="px-4 py-16 sm:px-6 lg:py-20">
          <RevealSection className="mx-auto max-w-6xl space-y-10">
            <div className="max-w-[680px] space-y-3">
              <p className="caption-3 uppercase tracking-wider text-[var(--accent-teal)]">
                Why families use CALLSHIELD AI
              </p>
              <h2 className="heading-3 text-[var(--text-primary)]">
                Clear steps when every second feels urgent
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {BENEFITS.map((item) => (
                <article key={item.title} className="cs-card rounded-2xl p-8">
                  <div className="flex items-start gap-4">
                    <CheckCircle
                      size={24}
                      weight="fill"
                      className="mt-1 shrink-0 text-[var(--accent-teal)]"
                      aria-hidden="true"
                    />
                    <div className="space-y-2">
                      <h3 className="title-2 text-[var(--text-primary)]">{item.title}</h3>
                      <p className="body-6 text-[var(--text-secondary)]">{item.detail}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </RevealSection>
        </section>

        {/* 4. Mandatory Tagline Reveal Section (B11) */}
        <section className="px-4 py-20 sm:px-6 lg:py-24" aria-label="Core Verification Principle">
          <div className="cs-card mx-auto max-w-6xl rounded-3xl p-8 sm:p-16">
            <TaglineReveal
              lines={[
                "Trust the person, not just the voice.",
                "Always verify independently before you act.",
              ]}
            />
          </div>
        </section>

        {/* 5. How It Works */}
        <section id="how-it-works" className="px-4 py-16 sm:px-6 lg:py-20">
          <RevealSection className="mx-auto max-w-6xl space-y-10">
            <div className="max-w-[680px] space-y-3">
              <p className="caption-3 uppercase tracking-wider text-[var(--accent-link)]">
                How it works
              </p>
              <h2 className="heading-3 text-[var(--text-primary)]">
                Three practical steps from doubt to safe action
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <article className="cs-card rounded-2xl p-8">
                <div className="space-y-4">
                  <span
                    aria-hidden="true"
                    className="font-mono-data title-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] text-[var(--accent-link)]"
                  >
                    01
                  </span>
                  <h3 className="title-2 text-[var(--text-primary)]">
                    Step 1: Analyze suspicious words
                  </h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Paste a call transcript, text message, or email. Our rule engine scores ten
                    behavioral risk signals and quotes the exact evidence.
                  </p>
                </div>
              </article>

              <article className="cs-card rounded-2xl p-8">
                <div className="space-y-4">
                  <span
                    aria-hidden="true"
                    className="font-mono-data title-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] text-[var(--accent-teal)]"
                  >
                    02
                  </span>
                  <h3 className="title-2 text-[var(--text-primary)]">
                    Step 2: Check and call back
                  </h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Test a family Safe Word or challenge question, then confirm through a callback
                    to a previously saved number.
                  </p>
                </div>
              </article>

              <article className="cs-card rounded-2xl p-8">
                <div className="space-y-4">
                  <span
                    aria-hidden="true"
                    className="font-mono-data title-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] text-[var(--accent-link)]"
                  >
                    03
                  </span>
                  <h3 className="title-2 text-[var(--text-primary)]">
                    Step 3: Train your household
                  </h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Run Future Drills across beginner, intermediate, and advanced impersonation
                    scripts so everyone knows what to do first.
                  </p>
                </div>
              </article>
            </div>
          </RevealSection>
        </section>

        {/* 6. Six Core Capabilities & Future Scenarios */}
        <section className="px-4 py-16 sm:px-6 lg:py-20">
          <RevealSection className="mx-auto max-w-6xl space-y-10">
            <div className="max-w-[680px] space-y-3">
              <p className="caption-3 uppercase tracking-wider text-[var(--accent-teal)]">
                Complete protection workspace
              </p>
              <h2 className="heading-3 text-[var(--text-primary)]">
                Built for families, seniors, students, and small teams
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <article className="cs-card-elevated rounded-2xl p-8">
                <div className="space-y-3">
                  <ShieldWarning
                    size={26}
                    weight="fill"
                    className="text-[var(--accent-link)]"
                    aria-hidden="true"
                  />
                  <h3 className="title-2 text-[var(--text-primary)]">Explainable Scam Analyzer</h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Deterministic scoring from 0 to 100 with alternative explanations and clear
                    analysis limits.
                  </p>
                </div>
              </article>

              <article className="cs-card-elevated rounded-2xl p-8">
                <div className="space-y-3">
                  <Key
                    size={26}
                    weight="fill"
                    className="text-[var(--accent-teal)]"
                    aria-hidden="true"
                  />
                  <h3 className="title-2 text-[var(--text-primary)]">Safe Word Protocol</h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Keyed server hashes, phrase rotation, and rate limited verification checks with
                    brute force cooldowns.
                  </p>
                </div>
              </article>

              <article className="cs-card-elevated rounded-2xl p-8">
                <div className="space-y-3">
                  <GraduationCap
                    size={26}
                    weight="fill"
                    className="text-[var(--accent-link)]"
                    aria-hidden="true"
                  />
                  <h3 className="title-2 text-[var(--text-primary)]">
                    Future Drills and Voice Lab
                  </h3>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Six interactive impersonation simulations plus audio inspection that never
                    fabricates deepfake proof.
                  </p>
                </div>
              </article>
            </div>

            <div className="cs-card-caution rounded-2xl p-8">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      size={20}
                      weight="fill"
                      className="text-[var(--accent-teal)]"
                      aria-hidden="true"
                    />
                    <h3 className="title-3 text-[var(--text-primary)]">
                      How your privacy is protected
                    </h3>
                  </div>
                  <p className="body-6 text-[var(--text-secondary)]">
                    Passwords use Argon2id. Sessions run on HTTP only server tracked cookies. Family
                    safe phrases are never stored in plain text or exposed in API responses.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <UsersThree
                      size={20}
                      weight="fill"
                      className="text-[var(--accent-amber)]"
                      aria-hidden="true"
                    />
                    <h3 className="title-3 text-[var(--text-primary)]">
                      Honest security boundaries
                    </h3>
                  </div>
                  <p className="body-6 text-[var(--text-secondary)]">
                    No tool can guarantee total fraud prevention. Heuristic risk bands indicate
                    suspicious patterns, not mathematical probabilities. Independent callback
                    verification remains essential.
                  </p>
                </div>
              </div>
            </div>
          </RevealSection>
        </section>

        {/* 7. FAQ */}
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

        {/* 8. Risk Reversal & Final CTA */}
        <section className="px-4 py-16 sm:px-6 lg:py-24">
          <RevealSection className="mx-auto max-w-4xl">
            <div className="cs-card-elevated space-y-6 rounded-3xl p-8 text-center sm:p-12">
              <h2 className="heading-3 mx-auto max-w-[680px] text-[var(--text-primary)]">
                Set up your family verification protocol today
              </h2>
              <p className="body-3 mx-auto max-w-[680px] text-[var(--text-secondary)]">
                Create your workspace in under two minutes with no credit card required. Invite
                family members, add trusted callback numbers, and practice your first drill
                together.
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
      </main>

      {/* Footer */}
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
    </div>
  );
}
