"use client";

import React from "react";
import { ClockCountdown } from "@phosphor-icons/react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { ApprovalActionType } from "@/types/api";

interface ApprovalRequestFormProps {
  actionType: ApprovalActionType;
  amount: string;
  note: string;
  submitting: boolean;
  formErr: string | null;
  onActionTypeChange: (value: ApprovalActionType) => void;
  onAmountChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
}

/**
 * Form card for creating a Guardian Co-Approval request with client-side validation
 * against OTPs or card/account numbers.
 */
export function ApprovalRequestForm({
  actionType,
  amount,
  note,
  submitting,
  formErr,
  onActionTypeChange,
  onAmountChange,
  onNoteChange,
  onSubmit,
}: ApprovalRequestFormProps) {
  return (
    <section
      className="cs-card space-y-5 rounded-2xl p-6 lg:col-span-5"
      aria-label="Request Guardian Co-Approval"
    >
      <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
        <ClockCountdown
          size={22}
          weight="fill"
          className="text-[var(--accent-link)]"
          aria-hidden="true"
        />
        <span>New approval request</span>
      </h2>

      {formErr && <AlertBanner variant="error" message={formErr} />}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="approval-action-type" className="body-4 block text-[var(--text-primary)]">
            Action type
          </label>
          <select
            id="approval-action-type"
            value={actionType}
            onChange={(e) => onActionTypeChange(e.target.value as ApprovalActionType)}
            className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2"
          >
            <option value="money_transfer">Money transfer (10 min pause)</option>
            <option value="change_bank_details">Change bank details (10 min pause)</option>
            <option value="share_otp">Share one-time code / OTP (2 min pause)</option>
            <option value="other">Other high-risk action (2 min pause)</option>
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="approval-amount" className="body-4 block text-[var(--text-primary)]">
            Amount (optional)
          </label>
          <input
            id="approval-amount"
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="e.g. 250.00"
            className="cs-input font-mono-data body-3 min-h-[48px] w-full rounded-xl px-4 py-3"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="approval-note" className="body-4 block text-[var(--text-primary)]">
              Reason or context
            </label>
            <span className="caption-5 font-mono-data text-[var(--text-muted)]">
              {note.length}/280
            </span>
          </div>
          <textarea
            id="approval-note"
            rows={3}
            maxLength={280}
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="Explain who asked and why (e.g., Plumber invoice callback check)"
            className="cs-input body-5 w-full rounded-xl px-4 py-3"
          />
          <p className="caption-5 text-[var(--text-muted)]">
            Plain text only. Never enter 6-digit OTPs, PINs, or 12+ digit card or account numbers.
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="button-md cs-glass-btn-primary min-h-[48px] w-full rounded-xl px-4 py-2 disabled:opacity-60"
        >
          {submitting ? "Submitting request..." : "Submit approval request"}
        </button>
      </form>
    </section>
  );
}
