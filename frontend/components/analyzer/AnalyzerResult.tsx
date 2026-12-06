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
    <div className="rounded-xl border border-[#3B82F6] bg-[#1F1F1F] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="body-4 text-[#60A5FA]">{t("aiSecondOpinionTitle")}</p>
        <span className="font-mono-data caption-3 inline-flex items-center gap-2 rounded-lg border border-[#313131] bg-[#272727] px-3 py-1 text-[#D4D4D8]">
          {statusLabel}
        </span>
      </div>
      <p className="caption-5 mt-1 text-[#A1A1AA]">{t("aiExplanatoryNote")}</p>
      <p className="body-6 mt-3 text-[#D4D4D8]">{opinion.summary}</p>

      {opinion.signal_explanations.length > 0 && (
        <div className="mt-4">
          <h4 className="caption-3 uppercase tracking-wider text-[#D4D4D8]">
            {t("aiSignalExplanations")}
          </h4>
          <ul className="caption-2 mt-2 list-disc space-y-1 pl-4 text-[#D4D4D8]">
            {opinion.signal_explanations.map((item, index) => (
              <li key={`signal-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {opinion.alternative_explanations.length > 0 && (
        <div className="mt-4">
          <h4 className="caption-3 uppercase tracking-wider text-[#D4D4D8]">
            {t("aiAlternativeExplanations")}
          </h4>
          <ul className="caption-2 mt-2 list-disc space-y-1 pl-4 text-[#D4D4D8]">
            {opinion.alternative_explanations.map((item, index) => (
              <li key={`alternative-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {opinion.safety_recommendations.length > 0 && (
        <div className="mt-4">
          <h4 className="caption-3 uppercase tracking-wider text-[#D4D4D8]">
            {t("aiSafetyRecommendations")}
          </h4>
          <ul className="caption-2 mt-2 list-disc space-y-1 pl-4 text-[#D4D4D8]">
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
        <div className="space-y-4" aria-busy="true" aria-label={t("analyzingSignals")}>
          <div className="cs-skeleton h-16 rounded-xl" />
          <div className="cs-skeleton h-16 rounded-xl" />
          <div className="cs-skeleton h-32 rounded-xl" />
          <div className="cs-skeleton h-24 rounded-xl" />
        </div>
      ) : !result ? (
        <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-[#313131] bg-[#1F1F1F] p-8 text-center">
          <Info size={32} weight="bold" className="text-[#3B82F6]" aria-hidden="true" />
          <h2 className="title-2 mt-3 text-[#FFFFFF]">{t("readyTitle")}</h2>
          <p className="body-6 mt-2 max-w-sm text-[#D4D4D8]">{t("readyBody")}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">
                {t("heuristicRiskScore")}
              </p>
              <p className="font-mono-data heading-3 mt-1 text-[#FFFFFF]">
                {result.risk_score}
                <span className="title-2 text-[#A1A1AA]"> / 100</span>
              </p>
            </div>
            <RiskBadge category={result.risk_category} />
          </div>

          <div className="cs-card-caution rounded-xl p-4">
            <p className="body-6 text-[#FDE68A]">
              <strong className="body-4 text-[#FFFFFF]">{t("identityStatusLabel")}</strong>{" "}
              {t("identityStatusBody")}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="caption-3 uppercase tracking-wider text-[#D4D4D8]">
              {t("detectedIndicators", { count: result.detected_signals.length })}
            </h3>
            {result.detected_signals.length === 0 ? (
              <p className="body-6 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4 text-[#D4D4D8]">
                {t("noSignalsMatched")}
              </p>
            ) : (
              <ul className="space-y-3">
                {result.detected_signals.map((sig) => (
                  <li
                    key={sig.signal_id}
                    className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="body-1 text-[#FFFFFF]">{sig.name}</span>
                      <span className="font-mono-data caption-3 inline-flex items-center gap-2 rounded-lg border border-[#313131] bg-[#272727] px-3 py-1 text-[#60A5FA]">
                        {sig.severity === "critical" ? (
                          <ShieldWarning
                            size={14}
                            weight="bold"
                            className="text-[#FDA4AF]"
                            aria-hidden="true"
                          />
                        ) : sig.severity === "high" ? (
                          <Warning
                            size={14}
                            weight="bold"
                            className="text-[#FDBA74]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Info
                            size={14}
                            weight="bold"
                            className="text-[#FCD34D]"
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
                    <p className="caption-2 mt-2 text-[#D4D4D8]">{sig.explanation}</p>
                    <p className="font-mono-data caption-5 mt-2 rounded-lg border border-[#313131] bg-[#000000] px-3 py-2 text-[#5EEAD4]">
                      {t("evidenceLabel")} &ldquo;{sig.evidence}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="caption-3 uppercase tracking-wider text-[#D4D4D8]">
              {t("suggestedNextSteps")}
            </h3>
            <ul className="space-y-2">
              {result.suggested_next_steps.map((step, i) => (
                <li key={i} className="body-6 flex items-start gap-2 text-[#D4D4D8]">
                  <CheckCircle
                    size={18}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-[#14B8A6]"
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

          <div className="rounded-xl border border-[#313131] bg-[#000000] p-4">
            <p className="caption-3 flex items-center gap-2 uppercase tracking-wider text-[#A1A1AA]">
              <WarningCircle size={16} weight="bold" aria-hidden="true" />
              <span>{t("analysisLimitations")}</span>
            </p>
            <ul className="caption-5 mt-2 list-disc space-y-1 pl-4 text-[#A1A1AA]">
              {result.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onReportIncident}
              className="button-sm cs-btn-secondary min-h-[44px] rounded-xl px-3 py-2 text-[#FDA4AF] hover:border-[#E11D48]"
            >
              {t("reportIncident")}
            </button>
            {incidentFeedback && <span className="body-5 text-[#5EEAD4]">{incidentFeedback}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
