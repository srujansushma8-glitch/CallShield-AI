"use client";

import React from "react";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { computeTotalPages } from "@/lib/format";
import type { ProofHistoryListResponse } from "@/types/api";

interface ProofHistoryCardProps {
  history: ProofHistoryListResponse | null;
  historyPage: number;
  historyLoading: boolean;
  historyErr: string | null;
  onPageChange: (nextPage: number) => void;
}

/**
 * Displays paginated Proof-of-Person verification audit events without sensitive code values.
 */
export function ProofHistoryCard({
  history,
  historyPage,
  historyLoading,
  historyErr,
  onPageChange,
}: ProofHistoryCardProps) {
  const totalPages = history ? computeTotalPages(history.total, history.page_size) : 1;

  return (
    <section className="cs-card space-y-4 rounded-2xl p-6" aria-label="Verification History">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="title-2 text-[var(--text-primary)]">Recent verification history</h2>
        {history && history.total > 0 && (
          <p className="caption-5 text-[var(--text-muted)]">
            Page {history.page} of {totalPages} ({history.total} total)
          </p>
        )}
      </div>

      {historyErr && <AlertBanner variant="error" message={historyErr} />}

      {historyLoading ? (
        <div
          role="status"
          className="space-y-3"
          aria-busy="true"
          aria-label="Loading verification history"
        >
          <div className="cs-skeleton h-14 rounded-xl" />
          <div className="cs-skeleton h-14 rounded-xl" />
        </div>
      ) : !history || history.items.length === 0 ? (
        <p className="body-6 text-[var(--text-muted)]">
          No Proof-of-Person verifications recorded for this family yet.
        </p>
      ) : (
        <>
          <ul className="space-y-3">
            {history.items.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
              >
                <div className="space-y-1">
                  <p className="body-4 text-[var(--text-primary)]">
                    {ev.verifier_display_name} checked{" "}
                    {ev.target_display_name || "unrecognized member"}
                  </p>
                  <p className="caption-5 text-[var(--text-muted)]">
                    {new Date(ev.created_at).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`caption-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                    ev.verified
                      ? "border-[var(--border-teal)] bg-[var(--badge-low-bg)] text-[var(--accent-teal)]"
                      : "border-[var(--border-rose)] bg-[var(--badge-crit-bg)] text-[var(--accent-rose)]"
                  }`}
                >
                  {ev.verified ? (
                    <CheckCircle size={15} weight="fill" aria-hidden="true" />
                  ) : (
                    <XCircle size={15} weight="bold" aria-hidden="true" />
                  )}
                  <span>{ev.verified ? "Verified" : "Failed"}</span>
                </span>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={historyPage <= 1}
                onClick={() => onPageChange(historyPage - 1)}
                className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={historyPage >= totalPages}
                onClick={() => onPageChange(historyPage + 1)}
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
