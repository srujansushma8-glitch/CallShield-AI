import React from "react";
import { CheckCircle, LockKey, PhoneCall, Warning } from "@phosphor-icons/react/dist/ssr";
import { RevealSection } from "@/components/MotionPrimitives";
import { BENEFITS } from "./landingData";

export function ProblemBenefitsSection() {
  return (
    <>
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
              Short audio clips from social media or voicemail can be cloned quickly. Impersonators
              combine familiar speech with panic and secrecy so targets act before checking.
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
    </>
  );
}
