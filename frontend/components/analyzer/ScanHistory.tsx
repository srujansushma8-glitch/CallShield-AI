"use client";

import React from "react";
import type { ScanResult } from "@/types/api";
import { RiskBadge } from "@/components/RiskBadge";
import type { TranslationKey } from "@/lib/i18n";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

interface ScanHistoryProps {
  t: Translate;
  history: ScanResult[];
  historyPage: number;
  historyTotal: number;
  pageSize: number;
  onSelect: (scan: ScanResult) => void;
  onPageChange: (page: number) => void;
}

export function ScanHistory({
  t,
  history,
  historyPage,
  historyTotal,
  pageSize,
  onSelect,
  onPageChange,
}: ScanHistoryProps) {
  const totalPages = Math.max(1, Math.ceil(historyTotal / pageSize));

  return (
    <section className="cs-card space-y-4 rounded-2xl p-6" aria-label={t("savedScanAria")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="title-2 text-[var(--text-primary)]">{t("savedScanHistory")}</h2>
        {historyTotal > 0 && (
          <span className="font-mono-data caption-5 text-[var(--text-muted)]">
            {t("showingPage", { page: historyPage, totalPages, total: historyTotal })}
          </span>
        )}
      </div>
      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 text-center">
          <p className="body-6 text-[var(--text-secondary)]">{t("noSavedScans")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className="flex w-full flex-col justify-between gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4 text-left transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--accent-primary-hover)] hover:bg-[var(--surface-interactive)] active:scale-[0.99] sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="body-4 truncate text-[var(--text-primary)]">{item.input_text}</p>
                <p className="caption-5 mt-1 text-[var(--text-muted)]">
                  {item.communication_type.replace(/_/g, " ")} •{" "}
                  {new Date(item.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-mono-data body-1 text-[var(--text-primary)]">
                  {item.risk_score}/100
                </span>
                <RiskBadge category={item.risk_category} />
              </div>
            </button>
          ))}

          {historyTotal > pageSize && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={historyPage <= 1}
                onClick={() => onPageChange(historyPage - 1)}
                className="button-sm cs-btn-secondary min-h-[40px] rounded-lg px-3 py-2 disabled:opacity-50"
              >
                {t("previous")}
              </button>
              <button
                type="button"
                disabled={historyPage >= totalPages}
                onClick={() => onPageChange(historyPage + 1)}
                className="button-sm cs-btn-secondary min-h-[40px] rounded-lg px-3 py-2 disabled:opacity-50"
              >
                {t("next")}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
