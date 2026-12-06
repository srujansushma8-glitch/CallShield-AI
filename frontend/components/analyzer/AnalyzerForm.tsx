"use client";

import React from "react";
import { ShieldWarning, WarningCircle } from "@phosphor-icons/react";
import type { FamilyGroup } from "@/types/api";
import type { TranslationKey } from "@/lib/i18n";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

interface AnalyzerFormProps {
  t: Translate;
  communicationType: string;
  setCommunicationType: (value: string) => void;
  familyId: string;
  setFamilyId: (value: string) => void;
  families: FamilyGroup[];
  inputText: string;
  setInputText: (value: string) => void;
  includeAi: boolean;
  setIncludeAi: (value: boolean) => void;
  error: string | null;
  submitting: boolean;
  onSubmit: (event: React.FormEvent) => void;
  onLoadSample: () => void;
}

export function AnalyzerForm({
  t,
  communicationType,
  setCommunicationType,
  familyId,
  setFamilyId,
  families,
  inputText,
  setInputText,
  includeAi,
  setIncludeAi,
  error,
  submitting,
  onSubmit,
  onLoadSample,
}: AnalyzerFormProps) {
  return (
    <section
      className="cs-card space-y-6 rounded-2xl p-6 lg:col-span-6"
      aria-label={t("submitCommunicationAria")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="title-2 text-[var(--text-primary)]">{t("submitSuspicious")}</h2>
        <button
          type="button"
          onClick={onLoadSample}
          className="button-sm cs-glass-btn-secondary min-h-[40px] rounded-lg px-3 py-2 text-[var(--accent-link)]"
        >
          {t("loadSample")}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{error}</span>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="comm-type" className="body-4 block text-[var(--text-primary)]">
              {t("communicationType")}
            </label>
            <select
              id="comm-type"
              value={communicationType}
              onChange={(e) => setCommunicationType(e.target.value)}
              className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2"
            >
              <option value="call_transcript">{t("communicationCall")}</option>
              <option value="sms">{t("communicationSms")}</option>
              <option value="email">{t("communicationEmail")}</option>
              <option value="payment_request">{t("communicationPayment")}</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="scan-family" className="body-4 block text-[var(--text-primary)]">
              {t("familyGroupOptional")}
            </label>
            <select
              id="scan-family"
              value={familyId}
              onChange={(e) => setFamilyId(e.target.value)}
              className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2"
            >
              <option value="">{t("personalWorkspace")}</option>
              {families.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="scan-text" className="body-4 block text-[var(--text-primary)]">
              {t("messageDetails")}
            </label>
            <span className="font-mono-data caption-5 text-[var(--text-muted)]">
              {inputText.length.toLocaleString()} / 15,000
            </span>
          </div>
          <textarea
            id="scan-text"
            rows={7}
            maxLength={15000}
            aria-invalid={Boolean(error)}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={t("messagePlaceholder")}
            className="cs-input body-3 w-full rounded-xl p-4"
          />
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] px-4 py-2">
          <input
            type="checkbox"
            checked={includeAi}
            onChange={(e) => setIncludeAi(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--surface-border-strong)] bg-[var(--surface-canvas)] text-[var(--accent-primary)]"
          />
          <span className="body-6 text-[var(--text-secondary)]">{t("includeAi")}</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="button-md cs-glass-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2 disabled:opacity-60"
        >
          <ShieldWarning size={20} weight="bold" aria-hidden="true" />
          <span>{submitting ? t("analyzingSignals") : t("analyzeRiskSignals")}</span>
        </button>
      </form>
    </section>
  );
}
