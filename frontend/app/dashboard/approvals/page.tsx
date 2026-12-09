"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClockCountdown } from "@phosphor-icons/react";
import { api, buildQueryString, getErrorMessage } from "@/lib/api";
import { hasSensitiveNotePattern, validatePositiveAmount } from "@/lib/validation";
import { useAuth } from "@/hooks/useAuth";
import { useFamilySelection } from "@/hooks/useFamilySelection";
import { SafetyBanner } from "@/components/SafetyBanner";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { FamilySelectCard } from "@/components/ui/FamilySelectCard";
import { ApprovalRequestForm } from "@/components/approvals/ApprovalRequestForm";
import { ApprovalQueueCard } from "@/components/approvals/ApprovalQueueCard";
import type { ActionApproval, ActionApprovalListResponse, ApprovalActionType } from "@/types/api";

const APPROVALS_PAGE_SIZE = 10;

export default function ApprovalsPage() {
  const { user } = useAuth();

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
    const query = buildQueryString({ page: nextPage, page_size: APPROVALS_PAGE_SIZE });
    try {
      const data = await api.get<ActionApprovalListResponse>(
        `/api/families/${fid}/approvals${query}`
      );
      setApprovals(data);
      setNowMs(Date.now());
    } catch (err) {
      setListErr(getErrorMessage(err, "Could not load approval requests."));
    } finally {
      setListLoading(false);
    }
  }, []);

  const onInitialFamily = useCallback((fid: string) => loadApprovals(fid, 1), [loadApprovals]);

  const { families, selectedFamilyId, setSelectedFamilyId, loading, loadError } =
    useFamilySelection(onInitialFamily);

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
    const sensitiveErr = hasSensitiveNotePattern(trimmedNote);
    if (sensitiveErr) {
      setFormErr(sensitiveErr);
      return;
    }

    const amountErr = validatePositiveAmount(amount);
    if (amountErr) {
      setFormErr(amountErr);
      return;
    }

    setSubmitting(true);
    try {
      await api.post<ActionApproval>(`/api/families/${selectedFamilyId}/approvals`, {
        action_type: actionType,
        amount: amount.trim() || null,
        note: trimmedNote,
      });
      setAmount("");
      setNote("");
      setPage(1);
      setStatusMsg(
        "Approval request created. Cooling-off pause started; ask another family member to review."
      );
      await loadApprovals(selectedFamilyId, 1);
    } catch (err) {
      setFormErr(getErrorMessage(err, "Could not create approval request."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (approvalId: string, action: "approve" | "reject" | "cancel") => {
    setActionErr(null);
    setActionBusyId(approvalId);
    try {
      const updated = await api.post<ActionApproval>(`/api/approvals/${approvalId}/${action}`);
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
      setActionErr(getErrorMessage(err, `Could not ${action} request.`));
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    void loadApprovals(selectedFamilyId, nextPage);
  };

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

      {loadError && <AlertBanner variant="error" message={loadError} />}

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
          <FamilySelectCard
            selectId="approvals-family-select"
            families={families}
            selectedFamilyId={selectedFamilyId}
            onSelect={handleSelectFamily}
          />

          <div role="status" aria-live="polite" className="sr-only">
            {statusMsg}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <ApprovalRequestForm
              actionType={actionType}
              amount={amount}
              note={note}
              submitting={submitting}
              formErr={formErr}
              onActionTypeChange={setActionType}
              onAmountChange={setAmount}
              onNoteChange={setNote}
              onSubmit={handleCreate}
            />

            <ApprovalQueueCard
              approvals={approvals}
              listLoading={listLoading}
              listErr={listErr}
              actionErr={actionErr}
              actionBusyId={actionBusyId}
              currentUserId={user?.id}
              nowMs={nowMs}
              page={page}
              onDecision={handleDecision}
              onPageChange={handlePageChange}
            />
          </div>
        </>
      )}
    </div>
  );
}
