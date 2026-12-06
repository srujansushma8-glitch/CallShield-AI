"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  ClockCountdown,
  HourglassHigh,
  Prohibit,
  ShieldCheck,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { SafetyBanner } from "@/components/SafetyBanner";
import type {
  ActionApproval,
  ActionApprovalListResponse,
  ApprovalActionType,
  ApprovalStatus,
  FamilyGroup,
} from "@/types/api";

const APPROVALS_PAGE_SIZE = 10;

const ACTION_TYPE_LABELS: Record<ApprovalActionType, string> = {
  money_transfer: "Money transfer",
  share_otp: "Share one-time code (OTP)",
  change_bank_details: "Change bank details",
  other: "Other high-risk action",
};

const STATUS_BADGE_MAP: Record<
  ApprovalStatus,
  {
    label: string;
    classes: string;
    Icon: React.ComponentType<{
      size?: number;
      weight?: "bold" | "fill" | "regular";
      className?: string;
    }>;
  }
> = {
  pending: {
    label: "Pending review",
    classes: "border-[var(--border-amber)] bg-[var(--badge-mod-bg)] text-[var(--accent-amber)]",
    Icon: HourglassHigh,
  },
  approved: {
    label: "Approved",
    classes: "border-[var(--border-teal)] bg-[var(--badge-low-bg)] text-[var(--accent-teal)]",
    Icon: CheckCircle,
  },
  rejected: {
    label: "Rejected",
    classes: "border-[var(--border-rose)] bg-[var(--badge-crit-bg)] text-[var(--accent-rose)]",
    Icon: XCircle,
  },
  expired: {
    label: "Expired",
    classes:
      "border-[var(--surface-border-strong)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]",
    Icon: ClockCountdown,
  },
  cancelled: {
    label: "Cancelled",
    classes:
      "border-[var(--surface-border-strong)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]",
    Icon: Prohibit,
  },
};

function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function hasSensitivePattern(note: string): string | null {
  if (/(?<!\d)\d{6}(?!\d)/.test(note)) {
    return "Do not include 6-digit OTP or verification codes in the note.";
  }
  if (/(?:\d[\s-]*){12,}/.test(note)) {
    return "Do not include 12+ digit card or bank account numbers in the note.";
  }
  return null;
}

export default function ApprovalsPage() {
  const { user } = useAuth();
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  // Create form state
  const [actionType, setActionType] = useState<ApprovalActionType>("money_transfer");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  // List & live timer state
  const [approvals, setApprovals] = useState<ActionApprovalListResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listErr, setListErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const loadApprovals = useCallback(async (fid: string, nextPage: number) => {
    if (!fid) return;
    setListLoading(true);
    setListErr(null);
    try {
      const data = await apiRequest<ActionApprovalListResponse>(
        `/api/families/${fid}/approvals?page=${nextPage}&page_size=${APPROVALS_PAGE_SIZE}`
      );
      setApprovals(data);
      setNowMs(Date.now());
    } catch (err) {
      setListErr(err instanceof ApiError ? err.detail : "Could not load approval requests.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await apiRequest<FamilyGroup[]>("/api/families");
        if (!active) return;
        setFamilies(list);
        if (list.length > 0) {
          setSelectedFamilyId(list[0].id);
          await loadApprovals(list[0].id, 1);
        }
      } catch (err) {
        if (active) {
          setLoadErr(err instanceof ApiError ? err.detail : "Could not load family groups.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadApprovals]);

  // Live 1s cooling-off countdown timer
  const hasActiveCoolingOff = Boolean(
    approvals?.items.some(
      (item) =>
        (item.status === "pending" || item.status === "approved") &&
        Date.parse(item.cooling_off_until) > nowMs
    )
  );

  useEffect(() => {
    if (!hasActiveCoolingOff) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasActiveCoolingOff]);

  const handleSelectFamily = (nextId: string) => {
    setSelectedFamilyId(nextId);
    setPage(1);
    setFormErr(null);
    setActionErr(null);
    setStatusMsg("");
    void loadApprovals(nextId, 1);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormErr(null);
    setActionErr(null);
    if (!selectedFamilyId) return;

    const trimmedNote = note.trim();
    const sensitiveErr = hasSensitivePattern(trimmedNote);
    if (sensitiveErr) {
      setFormErr(sensitiveErr);
      return;
    }

    const parsedAmount = amount.trim();
    if (parsedAmount) {
      const numeric = Number(parsedAmount);
      if (Number.isNaN(numeric) || numeric <= 0) {
        setFormErr("Amount must be a positive number.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await apiRequest<ActionApproval>(`/api/families/${selectedFamilyId}/approvals`, {
        method: "POST",
        body: JSON.stringify({
          action_type: actionType,
          amount: parsedAmount || null,
          note: trimmedNote,
        }),
      });
      setAmount("");
      setNote("");
      setPage(1);
      setStatusMsg(
        "Approval request created. Cooling-off pause started; ask another family member to review."
      );
      await loadApprovals(selectedFamilyId, 1);
    } catch (err) {
      setFormErr(err instanceof ApiError ? err.detail : "Could not create approval request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (approvalId: string, action: "approve" | "reject" | "cancel") => {
    setActionErr(null);
    setActionBusyId(approvalId);
    try {
      const updated = await apiRequest<ActionApproval>(`/api/approvals/${approvalId}/${action}`, {
        method: "POST",
      });
      const label =
        action === "approve" ? "approved" : action === "reject" ? "rejected" : "cancelled";
      setStatusMsg(
        `Request ${label}.${
          updated.status === "approved" && !updated.can_proceed
            ? " Wait for the cooling-off timer to finish before proceeding."
            : ""
        }`
      );
      await loadApprovals(selectedFamilyId, page);
    } catch (err) {
      setActionErr(err instanceof ApiError ? err.detail : `Could not ${action} request.`);
    } finally {
      setActionBusyId(null);
    }
  };

  const totalPages = approvals ? Math.max(1, Math.ceil(approvals.total / approvals.page_size)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading-4 text-[var(--text-primary)]">Guardian Co-Approval</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">
          Require a trusted family member&apos;s review and a mandatory cooling-off pause before
          high-risk financial or security actions.
        </p>
      </div>

      <SafetyBanner
        title="What to do on a suspicious call"
        message="Scams depend on urgency so you act before thinking. Before transferring money, sharing a one-time code, or changing bank details, submit a request here. Another family member must approve it and the cooling-off timer must reach zero before you proceed."
      />

      {loadErr && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{loadErr}</span>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="space-y-6"
          aria-busy="true"
          aria-label="Loading Guardian Co-Approval"
        >
          <div className="cs-skeleton h-20 rounded-2xl" />
          <div className="cs-skeleton h-72 rounded-2xl" />
        </div>
      ) : families.length === 0 ? (
        <div className="cs-card space-y-4 rounded-2xl p-8 text-center">
          <ClockCountdown
            size={36}
            weight="bold"
            className="mx-auto text-[var(--accent-primary-hover)]"
            aria-hidden="true"
          />
          <h2 className="heading-5 text-[var(--text-primary)]">Create a family group first</h2>
          <p className="body-6 mx-auto max-w-md text-[var(--text-secondary)]">
            Guardian Co-Approval requires at least one family group so another trusted member can
            review your high-risk requests.
          </p>
          <Link
            href="/dashboard/family"
            className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-4 py-2"
          >
            Go to Family Network
          </Link>
        </div>
      ) : (
        <>
          <section className="cs-card rounded-2xl p-5" aria-label="Select Family Group">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="approvals-family-select"
                className="body-4 text-[var(--text-primary)]"
              >
                Active family group
              </label>
              <select
                id="approvals-family-select"
                value={selectedFamilyId}
                onChange={(e) => handleSelectFamily(e.target.value)}
                className="cs-input body-5 min-h-[44px] rounded-xl px-3 py-2 sm:w-72"
              >
                {families.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <div role="status" aria-live="polite" className="sr-only">
            {statusMsg}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Create Request Form */}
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

              {formErr && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
                >
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="body-6">{formErr}</span>
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="approval-action-type"
                    className="body-4 block text-[var(--text-primary)]"
                  >
                    Action type
                  </label>
                  <select
                    id="approval-action-type"
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value as ApprovalActionType)}
                    className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2"
                  >
                    <option value="money_transfer">Money transfer (10 min pause)</option>
                    <option value="change_bank_details">Change bank details (10 min pause)</option>
                    <option value="share_otp">Share one-time code / OTP (2 min pause)</option>
                    <option value="other">Other high-risk action (2 min pause)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="approval-amount"
                    className="body-4 block text-[var(--text-primary)]"
                  >
                    Amount (optional)
                  </label>
                  <input
                    id="approval-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 250.00"
                    className="cs-input font-mono-data body-3 min-h-[48px] w-full rounded-xl px-4 py-3"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="approval-note"
                      className="body-4 block text-[var(--text-primary)]"
                    >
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
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Explain who asked and why (e.g., Plumber invoice callback check)"
                    className="cs-input body-5 w-full rounded-xl px-4 py-3"
                  />
                  <p className="caption-5 text-[var(--text-muted)]">
                    Plain text only. Never enter 6-digit OTPs, PINs, or 12+ digit card or account
                    numbers.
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

            {/* Requests List */}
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

              {actionErr && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
                >
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="body-6">{actionErr}</span>
                </div>
              )}

              {listErr && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
                >
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="body-6">{listErr}</span>
                </div>
              )}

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
                  No co-approval requests yet. Create one before taking a high-risk action under
                  pressure.
                </p>
              ) : (
                <>
                  <ul className="space-y-4">
                    {approvals.items.map((item) => {
                      const badge = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.pending;
                      const StatusIcon = badge.Icon;
                      const coolingEndMs = Date.parse(item.cooling_off_until);
                      const expiresMs = Date.parse(item.expires_at);
                      const liveRemainingSecs = Math.max(
                        0,
                        Math.ceil((coolingEndMs - nowMs) / 1000)
                      );
                      const coolingComplete = liveRemainingSecs === 0;
                      const canProceedNow =
                        item.status === "approved" && coolingComplete && nowMs < expiresMs;
                      const isRequester = Boolean(user && item.requester_id === user.id);
                      const isPending = item.status === "pending";
                      const canApproveOrReject = isPending && !isRequester;
                      const canCancel = isPending && isRequester;
                      const isBusy = actionBusyId === item.id;

                      let disabledReason = "";
                      if (!isPending) {
                        disabledReason = `Request is already ${item.status}.`;
                      } else if (isRequester) {
                        disabledReason =
                          "Approve and Reject are disabled because another family member must decide your request.";
                      } else {
                        disabledReason =
                          "Cancel is disabled because only the requester can cancel.";
                      }

                      const reasonId = `approval-reason-${item.id}`;

                      return (
                        <li
                          key={item.id}
                          className="space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
                        >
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
                                  <span>
                                    {canProceedNow ? "Ready to proceed" : "Wait for cooling-off"}
                                  </span>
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
                              <span className="text-[var(--text-muted)]">
                                Reviewed by {item.approver_display_name}
                              </span>
                            )}
                          </div>

                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={!canApproveOrReject || isBusy}
                                aria-describedby={reasonId}
                                onClick={() => handleDecision(item.id, "approve")}
                                className="button-sm cs-glass-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <CheckCircle size={16} weight="bold" aria-hidden="true" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={!canApproveOrReject || isBusy}
                                aria-describedby={reasonId}
                                onClick={() => handleDecision(item.id, "reject")}
                                className="button-sm cs-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 hover:border-[var(--border-rose)] hover:text-[var(--accent-rose)] disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <XCircle size={16} weight="bold" aria-hidden="true" />
                                <span>Reject</span>
                              </button>
                              <button
                                type="button"
                                disabled={!canCancel || isBusy}
                                aria-describedby={reasonId}
                                onClick={() => handleDecision(item.id, "cancel")}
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
                    })}
                  </ul>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => {
                          const next = page - 1;
                          setPage(next);
                          void loadApprovals(selectedFamilyId, next);
                        }}
                        className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => {
                          const next = page + 1;
                          setPage(next);
                          void loadApprovals(selectedFamilyId, next);
                        }}
                        className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
