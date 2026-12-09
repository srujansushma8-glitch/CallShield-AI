"use client";

import React from "react";
import { CheckCircle, ClockCountdown, Prohibit, ShieldCheck, XCircle } from "@phosphor-icons/react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { computeTotalPages, formatDuration } from "@/lib/format";
import { ACTION_TYPE_LABELS, STATUS_BADGE_MAP } from "@/components/approvals/approvalMeta";
import type { ActionApproval, ActionApprovalListResponse } from "@/types/api";

interface ApprovalQueueCardProps {
  approvals: ActionApprovalListResponse | null;
  listLoading: boolean;
  listErr: string | null;
  actionErr: string | null;
  actionBusyId: string | null;
  currentUserId?: string;
  nowMs: number;
  page: number;
  onDecision: (approvalId: string, action: "approve" | "reject" | "cancel") => void;
  onPageChange: (nextPage: number) => void;
}

function getDisabledExplanation(isPending: boolean, status: string, isRequester: boolean): string {
  if (!isPending) {
    return `Request is already ${status}.`;
  }
  if (isRequester) {
    return "Approve and Reject are disabled because another family member must decide your request.";
  }
  return "Cancel is disabled because only the requester can cancel.";
}

function ApprovalRow({
  item,
  currentUserId,
  nowMs,
  isBusy,
  onDecision,
}: {
  item: ActionApproval;
  currentUserId?: string;
  nowMs: number;
  isBusy: boolean;
  onDecision: (approvalId: string, action: "approve" | "reject" | "cancel") => void;
}) {
  const badge = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.pending;
  const StatusIcon = badge.Icon;
  const liveRemainingSecs = Math.max(
    0,
    Math.ceil((Date.parse(item.cooling_off_until) - nowMs) / 1000)
  );
  const coolingComplete = liveRemainingSecs === 0;
  const canProceedNow =
    item.status === "approved" && coolingComplete && nowMs < Date.parse(item.expires_at);
  const isRequester = Boolean(currentUserId && item.requester_id === currentUserId);
  const isPending = item.status === "pending";
  const canApproveOrReject = isPending && !isRequester;
  const canCancel = isPending && isRequester;
  const disabledReason = getDisabledExplanation(isPending, item.status, isRequester);
  const reasonId = `approval-reason-${item.id}`;

  return (
    <li className="space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="body-4 text-[var(--text-primary)]">
              {ACTION_TYPE_LABELS[item.action_type] || item.action_type}
            </span>
            {item.amount !== null && (
              <span className="font-mono-data caption-3 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] px-2 py-0.5 text-[var(--text-primary)]">
                ${Number(item.amount).toFixed(2)}
              </span>
            )}
          </div>
          <p className="caption-5 text-[var(--text-muted)]">
            Requested by {item.requester_display_name} on{" "}
            {new Date(item.created_at).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`caption-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${badge.classes}`}
          >
            <StatusIcon size={15} weight="bold" aria-hidden="true" />
            <span>{badge.label}</span>
          </span>

          {item.status === "approved" && (
            <span
              className={`caption-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                canProceedNow
                  ? "border-[var(--border-teal)] bg-[var(--badge-low-bg)] text-[var(--accent-teal)]"
                  : "border-[var(--border-amber)] bg-[var(--badge-mod-bg)] text-[var(--accent-amber)]"
              }`}
            >
              {canProceedNow ? (
                <ShieldCheck size={15} weight="fill" aria-hidden="true" />
              ) : (
                <ClockCountdown size={15} weight="bold" aria-hidden="true" />
              )}
              <span>{canProceedNow ? "Ready to proceed" : "Wait for cooling-off"}</span>
            </span>
          )}
        </div>
      </div>

      {item.note && (
        <p className="body-6 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3 text-[var(--text-secondary)]">
          {item.note}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <ClockCountdown size={15} weight="bold" aria-hidden="true" />
          {coolingComplete ? (
            <span>Cooling-off complete</span>
          ) : (
            <span>
              Cooling off:{" "}
              <strong className="font-mono-data text-[var(--accent-amber)]">
                {formatDuration(liveRemainingSecs)} remaining
              </strong>
            </span>
          )}
        </span>
        {item.approver_display_name && (
          <span className="text-[var(--text-muted)]">Reviewed by {item.approver_display_name}</span>
        )}
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canApproveOrReject || isBusy}
            aria-describedby={reasonId}
            onClick={() => onDecision(item.id, "approve")}
            className="button-sm cs-glass-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CheckCircle size={16} weight="bold" aria-hidden="true" />
            <span>Approve</span>
          </button>
          <button
            type="button"
            disabled={!canApproveOrReject || isBusy}
            aria-describedby={reasonId}
            onClick={() => onDecision(item.id, "reject")}
            className="button-sm cs-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 hover:border-[var(--border-rose)] hover:text-[var(--accent-rose)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <XCircle size={16} weight="bold" aria-hidden="true" />
            <span>Reject</span>
          </button>
          <button
            type="button"
            disabled={!canCancel || isBusy}
            aria-describedby={reasonId}
            onClick={() => onDecision(item.id, "cancel")}
            className="button-sm cs-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Prohibit size={16} weight="bold" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        </div>
        <p id={reasonId} className="caption-5 text-[var(--text-muted)]">
          {disabledReason}
        </p>
      </div>
    </li>
  );
}

/**
 * Displays the paginated Guardian Co-Approval request queue with live cooling-off timers
 * and role-restricted action controls.
 */
export function ApprovalQueueCard({
  approvals,
  listLoading,
  listErr,
  actionErr,
  actionBusyId,
  currentUserId,
  nowMs,
  page,
  onDecision,
  onPageChange,
}: ApprovalQueueCardProps) {
  const totalPages = approvals ? computeTotalPages(approvals.total, approvals.page_size) : 1;

  return (
    <section
      className="cs-card space-y-5 rounded-2xl p-6 lg:col-span-7"
      aria-label="Guardian Co-Approval Requests"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="title-2 text-[var(--text-primary)]">Family approval queue</h2>
        {approvals && approvals.total > 0 && (
          <p className="caption-5 text-[var(--text-muted)]">
            Page {approvals.page} of {totalPages} ({approvals.total} total)
          </p>
        )}
      </div>

      {actionErr && <AlertBanner variant="error" message={actionErr} />}
      {listErr && <AlertBanner variant="error" message={listErr} />}

      {listLoading ? (
        <div
          role="status"
          className="space-y-3"
          aria-busy="true"
          aria-label="Loading approval queue"
        >
          <div className="cs-skeleton h-28 rounded-xl" />
          <div className="cs-skeleton h-28 rounded-xl" />
        </div>
      ) : !approvals || approvals.items.length === 0 ? (
        <p className="body-6 text-[var(--text-muted)]">
          No co-approval requests yet. Create one before taking a high-risk action under pressure.
        </p>
      ) : (
        <>
          <ul className="space-y-4">
            {approvals.items.map((item) => (
              <ApprovalRow
                key={item.id}
                item={item}
                currentUserId={currentUserId}
                nowMs={nowMs}
                isBusy={actionBusyId === item.id}
                onDecision={onDecision}
              />
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
                className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
