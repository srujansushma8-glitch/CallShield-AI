"use client";

import React from "react";
import { ArrowsClockwise, Clock, Eye, EyeSlash, Fingerprint } from "@phosphor-icons/react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { ProofCodeMe } from "@/types/api";

interface MyProofCodeCardProps {
  revealed: boolean;
  myCode: ProofCodeMe | null;
  secondsRemaining: number;
  autoHideRemaining: number;
  codeLoading: boolean;
  codeErr: string | null;
  statusMessage: string;
  onRevealToggle: () => void;
  onRotate: () => void;
}

/**
 * Displays the member's on-demand 6-digit Proof-of-Person rotating code with step
 * countdown bar, 60-second privacy auto-hide timer, and secret rotation trigger.
 */
export function MyProofCodeCard({
  revealed,
  myCode,
  secondsRemaining,
  autoHideRemaining,
  codeLoading,
  codeErr,
  statusMessage,
  onRevealToggle,
  onRotate,
}: MyProofCodeCardProps) {
  const stepSeconds = myCode?.step_seconds ?? 30;
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((secondsRemaining / stepSeconds) * 100))
  );

  return (
    <section className="cs-card space-y-5 rounded-2xl p-6" aria-label="My Proof-of-Person Code">
      <div className="flex items-center justify-between gap-3">
        <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
          <Fingerprint
            size={22}
            weight="fill"
            className="text-[var(--accent-link)]"
            aria-hidden="true"
          />
          <span>My rotating code</span>
        </h2>
        <span className="caption-4 rounded-full border border-[var(--surface-border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text-secondary)]">
          30s window
        </span>
      </div>

      <p className="body-6 text-[var(--text-secondary)]">
        Only reveal your code when a family member you trust asks you to verify yourself. It hides
        automatically after 60 seconds.
      </p>

      <div role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </div>

      {codeErr && <AlertBanner variant="error" message={codeErr} />}

      <div className="cs-card-elevated space-y-4 rounded-2xl p-5">
        {revealed && myCode ? (
          <>
            <div className="text-center">
              <p className="caption-4 uppercase tracking-wider text-[var(--text-muted)]">
                Current verification code
              </p>
              <p
                className="font-mono-data mt-2 text-4xl font-bold tracking-[0.22em] text-[var(--text-primary)] sm:text-5xl"
                aria-label={`Your code is ${myCode.code.split("").join(" ")}`}
              >
                {myCode.code.slice(0, 3)} {myCode.code.slice(3)}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} weight="bold" aria-hidden="true" />
                  <span>
                    Refreshes in{" "}
                    <strong className="font-mono-data text-[var(--text-primary)]">
                      {secondsRemaining}s
                    </strong>
                  </span>
                </span>
                <span className="font-mono-data text-[var(--text-muted)]">
                  Auto-hides in {autoHideRemaining}s
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Code refresh countdown"
                aria-valuemin={0}
                aria-valuemax={stepSeconds}
                aria-valuenow={secondsRemaining}
                className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-interactive)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="py-4 text-center">
            <p className="font-mono-data text-3xl font-semibold tracking-[0.25em] text-[var(--text-muted)]">
              ••• •••
            </p>
            <p className="caption-2 mt-2 text-[var(--text-muted)]">
              Code is hidden to protect against shoulder-surfing.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onRevealToggle}
          disabled={codeLoading}
          aria-expanded={revealed}
          className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 disabled:opacity-60"
        >
          {revealed ? (
            <>
              <EyeSlash size={18} weight="bold" aria-hidden="true" />
              <span>Hide code</span>
            </>
          ) : (
            <>
              <Eye size={18} weight="bold" aria-hidden="true" />
              <span>{codeLoading ? "Loading code..." : "Reveal my code"}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onRotate}
          className="button-sm cs-glass-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2"
        >
          <ArrowsClockwise size={18} weight="bold" aria-hidden="true" />
          <span>Rotate code</span>
        </button>
      </div>
    </section>
  );
}
