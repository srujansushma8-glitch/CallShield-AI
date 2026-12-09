"use client";

import React from "react";
import { CheckCircle, ShieldCheck, XCircle } from "@phosphor-icons/react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { FamilyMember, ProofVerifyResponse } from "@/types/api";

interface VerifyMemberCodeCardProps {
  otherActiveMembers: FamilyMember[];
  activeTargetId: string;
  candidateCode: string;
  verifying: boolean;
  verifyErr: string | null;
  verifyResult: ProofVerifyResponse | null;
  onTargetChange: (memberId: string) => void;
  onCodeChange: (digits: string) => void;
  onSubmit: (event: React.FormEvent) => void;
}

/**
 * Form card allowing a family member to verify a caller's spoken 6-digit Proof-of-Person code.
 */
export function VerifyMemberCodeCard({
  otherActiveMembers,
  activeTargetId,
  candidateCode,
  verifying,
  verifyErr,
  verifyResult,
  onTargetChange,
  onCodeChange,
  onSubmit,
}: VerifyMemberCodeCardProps) {
  return (
    <section className="cs-card space-y-5 rounded-2xl p-6" aria-label="Verify a Relative's Code">
      <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
        <ShieldCheck
          size={22}
          weight="fill"
          className="text-[var(--accent-teal)]"
          aria-hidden="true"
        />
        <span>Verify a relative&apos;s code</span>
      </h2>

      <p className="body-6 text-[var(--text-secondary)]">
        Select the family member who claims to be calling you, and type the 6-digit code they read
        aloud from their app.
      </p>

      {verifyErr && <AlertBanner variant="error" message={verifyErr} />}

      {verifyResult && (
        <div
          role="status"
          aria-live="polite"
          className={`space-y-2 rounded-xl border p-4 ${
            verifyResult.verified
              ? "border-[var(--alert-success-border)] bg-[var(--alert-success-bg)] text-[var(--alert-success-text)]"
              : "border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] text-[var(--alert-error-text)]"
          }`}
        >
          <div className="body-1 flex items-center gap-2">
            {verifyResult.verified ? (
              <CheckCircle size={20} weight="fill" aria-hidden="true" />
            ) : (
              <XCircle size={20} weight="bold" aria-hidden="true" />
            )}
            <span>
              {verifyResult.verified
                ? `Verified: ${verifyResult.member_display_name}`
                : "Verification failed"}
            </span>
          </div>
          <p className="body-6 text-[var(--text-secondary)]">{verifyResult.message}</p>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="proof-target-member" className="body-4 block text-[var(--text-primary)]">
            Family member claiming to call
          </label>
          <select
            id="proof-target-member"
            value={activeTargetId}
            onChange={(e) => onTargetChange(e.target.value)}
            disabled={otherActiveMembers.length === 0}
            className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2 disabled:opacity-60"
          >
            {otherActiveMembers.length > 0 ? (
              otherActiveMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name || m.invited_email}
                </option>
              ))
            ) : (
              <option value="">No other active family members yet</option>
            )}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="proof-candidate-code" className="body-4 block text-[var(--text-primary)]">
            6-digit code they read out
          </label>
          <input
            id="proof-candidate-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={candidateCode}
            onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="e.g. 482910"
            className="cs-input font-mono-data body-3 min-h-[48px] w-full rounded-xl px-4 py-3 tracking-[0.2em]"
          />
        </div>

        <button
          type="submit"
          disabled={verifying || otherActiveMembers.length === 0}
          className="button-md cs-glass-btn-primary min-h-[48px] w-full rounded-xl px-4 py-2 disabled:opacity-50"
        >
          {verifying ? "Verifying..." : "Verify code"}
        </button>
      </form>
    </section>
  );
}
