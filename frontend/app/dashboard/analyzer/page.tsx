"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest, ApiError } from "@/lib/api";
import type { FamilyGroup, ScanListResponse, ScanResult } from "@/types/api";
import { SafetyBanner } from "@/components/SafetyBanner";
import { useLocale } from "@/components/LocaleProvider";
import { AnalyzerForm } from "@/components/analyzer/AnalyzerForm";
import { AnalyzerResult } from "@/components/analyzer/AnalyzerResult";
import { ScanHistory } from "@/components/analyzer/ScanHistory";

const SAMPLE_TRANSCRIPT =
  "Grandma, it's me! I was just in a car accident and my phone broke so I'm calling from a friend's number. Please don't tell Mom or Dad. They need $1,800 via wire transfer or Apple gift cards immediately. Read me your bank verification OTP code right now!";

const HISTORY_PAGE_SIZE = 10;

export default function ScamAnalyzerPage() {
  const { t } = useLocale();
  const [communicationType, setCommunicationType] = useState("call_transcript");
  const [inputText, setInputText] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [includeAi, setIncludeAi] = useState(true);
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [history, setHistory] = useState<ScanResult[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [incidentFeedback, setIncidentFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadHistory = useCallback(async (page: number) => {
    try {
      const scanList = await apiRequest<ScanListResponse>(
        `/api/scans?page=${page}&page_size=${HISTORY_PAGE_SIZE}`
      );
      setHistory(scanList.items);
      setHistoryTotal(scanList.total);
      setHistoryPage(scanList.page);
    } catch {
      // Keep analyzer usable even if history fetch fails
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [famList, scanList] = await Promise.all([
          apiRequest<FamilyGroup[]>("/api/families"),
          apiRequest<ScanListResponse>(`/api/scans?page=1&page_size=${HISTORY_PAGE_SIZE}`),
        ]);
        if (active) {
          setFamilies(famList);
          setHistory(scanList.items);
          setHistoryTotal(scanList.total);
          setHistoryPage(scanList.page);
        }
      } catch {
        // Keep analyzer usable even if history fetch fails
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIncidentFeedback(null);

    if (inputText.trim().length < 3) {
      setError(t("errInputTooShort"));
      return;
    }

    setSubmitting(true);
    try {
      const scan = await apiRequest<ScanResult>("/api/scans", {
        method: "POST",
        body: JSON.stringify({
          communication_type: communicationType,
          input_text: inputText,
          family_id: familyId || null,
          include_ai_second_opinion: includeAi,
          save_to_account: true,
        }),
      });
      setResult(scan);
      await loadHistory(1);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : t("errAnalyzeFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportIncident = async () => {
    if (!result) return;
    setIncidentFeedback(null);
    try {
      await apiRequest("/api/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: `Reported ${result.communication_type.replace(/_/g, " ")} (Score ${result.risk_score} of 100)`,
          description: result.input_text.slice(0, 1000),
          channel:
            result.communication_type === "sms"
              ? "sms"
              : result.communication_type === "email"
                ? "email"
                : "phone_call",
          severity:
            result.risk_score >= 75 ? "critical" : result.risk_score >= 50 ? "high" : "medium",
          family_id: result.family_id,
          scan_id: result.id,
          callback_verified: false,
        }),
      });
      setIncidentFeedback(t("incidentSaved"));
    } catch (err) {
      setIncidentFeedback(err instanceof ApiError ? err.detail : t("incidentFailed"));
    }
  };

  const handleLoadSample = () => {
    setCommunicationType("call_transcript");
    setInputText(SAMPLE_TRANSCRIPT);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading-4 text-[var(--text-primary)]">{t("analyzerTitle")}</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">{t("analyzerSubtitle")}</p>
      </div>

      <SafetyBanner />

      <div className="grid gap-6 lg:grid-cols-12">
        <AnalyzerForm
          t={t}
          communicationType={communicationType}
          setCommunicationType={setCommunicationType}
          familyId={familyId}
          setFamilyId={setFamilyId}
          families={families}
          inputText={inputText}
          setInputText={setInputText}
          includeAi={includeAi}
          setIncludeAi={setIncludeAi}
          error={error}
          submitting={submitting}
          onSubmit={handleAnalyze}
          onLoadSample={handleLoadSample}
        />

        <AnalyzerResult
          t={t}
          result={result}
          submitting={submitting}
          incidentFeedback={incidentFeedback}
          onReportIncident={handleReportIncident}
        />
      </div>

      <ScanHistory
        t={t}
        history={history}
        historyPage={historyPage}
        historyTotal={historyTotal}
        pageSize={HISTORY_PAGE_SIZE}
        onSelect={setResult}
        onPageChange={(page) => void loadHistory(page)}
      />
    </div>
  );
}
