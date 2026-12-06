"use client";

import React from "react";
import { CheckCircle, Info, ShieldWarning, Warning, WarningCircle } from "@phosphor-icons/react";
import type { AiSecondOpinion, ScanResult } from "@/types/api";
import { RiskBadge } from "@/components/RiskBadge";
import type { TranslationKey } from "@/lib/i18n";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const AI_STATUS_KEYS: Record<string, TranslationKey> = {
  completed: "aiStatusCompleted",
  fallback: "aiStatusFallback",
  timeout: "aiStatusTimeout",
  unavailable: "aiStatusUnavailable",
};

function AiSecondOpinionPanel({ opinion, t }: { opinion: AiSecondOpinion; t: Translate }) {
  const statusLabel = AI_STATUS_KEYS[opinion.status] ?? opinion.status;

  return (
    <div className="rounded-xl border border-[var(--accent-primary-hover)] bg-[var(--surface-elevated)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="body-4 text-[var(--accent-link)]">{t("aiSecondOpinionTitle")}</p>
        <span className="font-mono-data caption-3 inline-flex items-center gap-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] px-3 py-1 text-[var(--text-secondary)]">
          {statusLabel}
        </span>
      </div>
      <p className="caption-5 mt-1 text-[var(--text-muted)]">{t("aiExplanatoryNote")}</p>
      <p className="body-6 mt-3 text-[var(--text-secondary)]">{opinion.summary}</p>

      {opinion.signal_explanations.length > 0 && (
        <div className="mt-4">
          <h4 className="caption-3 uppercase tracking-wider text-[var(--text-secondary)]">
            {t("aiSignalExplanations")}
          </h4>
          <ul className="caption-2 mt-2 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
            {opinion.signal_explanations.map((item, index) => (
              <li key={`signal-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {opinion.alternative_explanations.length > 0 && (
        <div className="mt-4">
          <h4 className="caption-3 uppercase tracking-wider text-[var(--text-secondary)]">
            {t("aiAlternativeExplanations")}
          </h4>
          <ul className="caption-2 mt-2 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
            {opinion.alternative_explanations.map((item, index) => (
              <li key={`alternative-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {opinion.safety_recommendations.length > 0 && (
        <div className="mt-4">
          <h4 className="caption-3 uppercase tracking-wider text-[var(--text-secondary)]">
            {t("aiSafetyRecommendations")}
          </h4>
          <ul className="caption-2 mt-2 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
            {opinion.safety_recommendations.map((item, index) => (
              <li key={`recommendation-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

interface AnalyzerResultProps {
  t: Translate;
  result: ScanResult | null;
  submitting: boolean;
  incidentFeedback: string | null;
  onReportIncident: () => void;
}

export function AnalyzerResult({
  t,
  result,
  submitting,
  incidentFeedback,
  onReportIncident,
}: AnalyzerResultProps) {
  return (
    <section
      className="cs-card space-y-6 rounded-2xl p-6 lg:col-span-6"
      aria-label={t("riskAssessmentAria")}
    >
      {submitting ? (
        <div
          role="status"
          className="space-y-4"
          aria-busy="true"
          aria-label={t("analyzingSignals")}
        >
          <div className="cs-skeleton h-16 rounded-xl" />
          <div className="cs-skeleton h-16 rounded-xl" />
          <div className="cs-skeleton h-32 rounded-xl" />
          <div className="cs-skeleton h-24 rounded-xl" />
        </div>
      ) : !result ? (
        <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-8 text-center">
          <Info size={32} weight="bold" className="text-[var(--accent-link)]" aria-hidden="true" />
          <h2 className="title-2 mt-3 text-[var(--text-primary)]">{t("readyTitle")}</h2>
          <p className="body-6 mt-2 max-w-sm text-[var(--text-secondary)]">{t("readyBody")}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[var(--text-muted)]">
                {t("heuristicRiskScore")}
              </p>
              <p className="font-mono-data heading-3 mt-1 text-[var(--text-primary)]">
                {result.risk_score}
                <span className="title-2 text-[var(--text-muted)]"> / 100</span>
              </p>
            </div>
            <RiskBadge category={result.risk_category} />
          </div>

          <div className="cs-card-caution rounded-xl p-4">
            <p className="body-6 text-[var(--accent-amber-soft)]">
              <strong className="body-4 text-[var(--text-primary)]">
                {t("identityStatusLabel")}
              </strong>{" "}
              {t("identityStatusBody")}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="caption-3 uppercase tracking-wider text-[var(--text-secondary)]">
              {t("detectedIndicators", { count: result.detected_signals.length })}
            </h3>
            {result.detected_signals.length === 0 ? (
              <p className="body-6 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4 text-[var(--text-secondary)]">
                {t("noSignalsMatched")}
              </p>
            ) : (
              <ul className="space-y-3">
                {result.detected_signals.map((sig) => (
                  <li
                    key={sig.signal_id}
                    className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="body-1 text-[var(--text-primary)]">{sig.name}</span>
                      <span className="font-mono-data caption-3 inline-flex items-center gap-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] px-3 py-1 text-[var(--accent-link)]">
                        {sig.severity === "critical" ? (
                          <ShieldWarning
                            size={14}
                            weight="bold"
                            className="text-[var(--accent-rose)]"
                            aria-hidden="true"
                          />
                        ) : sig.severity === "high" ? (
                          <Warning
                            size={14}
                            weight="bold"
                            className="text-[var(--accent-orange)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Info
                            size={14}
                            weight="bold"
                            className="text-[var(--accent-amber)]"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {t("pointsFormat", {
                            points: sig.assigned_points,
                            severity: sig.severity,
                          })}
                        </span>
                      </span>
                    </div>
                    <p className="caption-2 mt-2 text-[var(--text-secondary)]">{sig.explanation}</p>
                    <p className="font-mono-data caption-5 mt-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-canvas)] px-3 py-2 text-[var(--accent-teal)]">
                      {t("evidenceLabel")} &ldquo;{sig.evidence}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="caption-3 uppercase tracking-wider text-[var(--text-secondary)]">
              {t("suggestedNextSteps")}
            </h3>
            <ul className="space-y-2">
              {result.suggested_next_steps.map((step, i) => (
                <li key={i} className="body-6 flex items-start gap-2 text-[var(--text-secondary)]">
                  <CheckCircle
                    size={18}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-[var(--accent-teal)]"
                    aria-hidden="true"
                  />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {result.ai_second_opinion && (
            <AiSecondOpinionPanel opinion={result.ai_second_opinion} t={t} />
          )}

          <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-4">
            <p className="caption-3 flex items-center gap-2 uppercase tracking-wider text-[var(--text-muted)]">
              <WarningCircle size={16} weight="bold" aria-hidden="true" />
              <span>{t("analysisLimitations")}</span>
            </p>
            <ul className="caption-5 mt-2 list-disc space-y-1 pl-4 text-[var(--text-muted)]">
              {result.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onReportIncident}
              className="button-sm cs-btn-secondary min-h-[44px] rounded-xl px-3 py-2 text-[var(--accent-rose)] hover:border-[var(--border-rose)]"
            >
              {t("reportIncident")}
            </button>
            {incidentFeedback && (
              <span className="body-5 text-[var(--accent-teal)]">{incidentFeedback}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
