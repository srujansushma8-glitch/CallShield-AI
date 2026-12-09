import React from "react";
import {
  GraduationCap,
  Key,
  ShieldCheck,
  ShieldWarning,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import { RevealSection, TaglineReveal } from "@/components/MotionPrimitives";
import { HOW_IT_WORKS_STEPS } from "./landingData";

export function WorkflowCapabilitiesSection() {
  return (
    <>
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
            {HOW_IT_WORKS_STEPS.map((step) => (
              <article key={step.number} className="cs-card rounded-2xl p-8">
                <div className="space-y-4">
                  <span
                    aria-hidden="true"
                    className={`font-mono-data title-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] ${step.accentClass}`}
                  >
                    {step.number}
                  </span>
                  <h3 className="title-2 text-[var(--text-primary)]">{step.title}</h3>
                  <p className="body-6 text-[var(--text-secondary)]">{step.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </RevealSection>
      </section>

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
                <h3 className="title-2 text-[var(--text-primary)]">Future Drills and Voice Lab</h3>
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
                  <h3 className="title-3 text-[var(--text-primary)]">Honest security boundaries</h3>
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
    </>
  );
}
