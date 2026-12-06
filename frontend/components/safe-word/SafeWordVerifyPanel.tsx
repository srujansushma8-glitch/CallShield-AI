"use client";

import React, { useState } from "react";
import { CheckCircle, ShieldCheck, Warning, WarningCircle } from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import { GlassTabs } from "@/components/ui/GlassTabs";
import type { SafeWordOverview, VerifyResponse } from "@/types/api";

interface SafeWordVerifyPanelProps {
  selectedFamilyId: string;
  overview: SafeWordOverview | null;
  onRefresh: () => Promise<void>;
}

type VerifyMethod = "safe_word" | "challenge_question";

export function SafeWordVerifyPanel({
  selectedFamilyId,
  overview,
  onRefresh,
}: SafeWordVerifyPanelProps) {
  const [verifyMethod, setVerifyMethod] = useState<VerifyMethod>("safe_word");
  const [candidatePhrase, setCandidatePhrase] = useState("");
  const [selectedQuestionId, setSelectedQuestionId] = useState(
    overview?.challenge_questions[0]?.id ?? ""
  );
  const [candidateAnswer, setCandidateAnswer] = useState("");
  const [verifyResult, setVerifyResult] = useState<VerifyResponse | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);

  const activeQuestionId = overview?.challenge_questions.some((q) => q.id === selectedQuestionId)
    ? selectedQuestionId
    : (overview?.challenge_questions[0]?.id ?? "");

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setVerifyErr(null);
    setVerifyResult(null);
    if (!selectedFamilyId) return;
    if (verifyMethod === "safe_word" && !candidatePhrase.trim()) {
      setVerifyErr("Please enter the phrase spoken or sent by the requester.");
      return;
    }
    if (verifyMethod === "challenge_question" && (!activeQuestionId || !candidateAnswer.trim())) {
      setVerifyErr("Please select a challenge question and enter their answer.");
      return;
    }
    try {
      const payload =
        verifyMethod === "safe_word"
          ? { method: "safe_word", candidate_phrase: candidatePhrase }
          : {
              method: "challenge_question",
              challenge_question_id: activeQuestionId,
              candidate_answer: candidateAnswer,
            };
      const res = await apiRequest<VerifyResponse>(`/api/families/${selectedFamilyId}/verify`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setVerifyResult(res);
      setCandidatePhrase("");
      setCandidateAnswer("");
      await onRefresh();
    } catch (err) {
      setVerifyErr(err instanceof ApiError ? err.detail : "Verification check failed.");
    }
  };

  return (
    <section className="cs-card space-y-6 rounded-2xl p-6" aria-label="Verify a Suspicious Request">
      <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
        <ShieldCheck
          size={22}
          weight="fill"
          className="text-[var(--accent-teal)]"
          aria-hidden="true"
        />
        <span>Verify a suspicious request</span>
      </h2>

      {verifyErr && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{verifyErr}</span>
        </div>
      )}

      {verifyResult && (
        <div
          role="status"
          className={`space-y-3 rounded-xl border p-4 ${
            verifyResult.verified
              ? "border-[var(--alert-success-border)] bg-[var(--alert-success-bg)] text-[var(--alert-success-text)]"
              : "border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] text-[var(--alert-error-text)]"
          }`}
        >
          <div className="body-1 flex items-center gap-2">
            {verifyResult.verified ? (
              <CheckCircle size={20} weight="fill" aria-hidden="true" />
            ) : (
              <Warning size={20} weight="bold" aria-hidden="true" />
            )}
            <span>
              {verifyResult.verified
                ? "Phrase Matched (Still Unverified Identity)"
                : "Verification Failed"}
            </span>
          </div>
          <p className="body-6 text-[var(--text-secondary)]">{verifyResult.message}</p>
          <p className="caption-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3 text-[var(--text-primary)]">
            <strong>Independent Callback Procedure:</strong>{" "}
            {verifyResult.independent_callback_procedure}
          </p>
          <p className="font-mono-data caption-5 text-[var(--text-muted)]">
            Remaining attempts before cooldown: {verifyResult.remaining_attempts_before_cooldown}
          </p>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <GlassTabs
          ariaLabel="Verification Method"
          idPrefix="safeword-method"
          activeId={verifyMethod}
          onTabChange={(id) => setVerifyMethod(id as VerifyMethod)}
          tabs={[
            {
              id: "safe_word",
              label: "Safe Phrase",
              panel: (
                <div className="space-y-2">
                  <label
                    htmlFor="candidate-phrase"
                    className="body-4 block text-[var(--text-primary)]"
                  >
                    Phrase Spoken or Sent by Requester
                  </label>
                  <input
                    id="candidate-phrase"
                    type="text"
                    value={candidatePhrase}
                    onChange={(e) => setCandidatePhrase(e.target.value)}
                    placeholder="Enter the phrase they provided..."
                    className="cs-input body-3 min-h-[48px] w-full rounded-xl px-4 py-3"
                  />
                </div>
              ),
            },
            {
              id: "challenge_question",
              label: "Challenge Question",
              panel: (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="cq-select" className="body-4 block text-[var(--text-primary)]">
                      Select Challenge Question
                    </label>
                    <select
                      id="cq-select"
                      value={activeQuestionId}
                      onChange={(e) => setSelectedQuestionId(e.target.value)}
                      className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2"
                    >
                      {overview?.challenge_questions.length ? (
                        overview.challenge_questions.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.question_text}
                          </option>
                        ))
                      ) : (
                        <option value="">No challenge questions configured yet</option>
                      )}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label
                      htmlFor="candidate-answer"
                      className="body-4 block text-[var(--text-primary)]"
                    >
                      Answer Provided
                    </label>
                    <input
                      id="candidate-answer"
                      type="text"
                      value={candidateAnswer}
                      onChange={(e) => setCandidateAnswer(e.target.value)}
                      placeholder="Enter their answer..."
                      className="cs-input body-3 min-h-[48px] w-full rounded-xl px-4 py-3"
                    />
                  </div>
                </div>
              ),
            },
          ]}
        />

        <button
          type="submit"
          className="button-md cs-glass-btn-primary min-h-[48px] w-full rounded-xl px-3 py-2"
        >
          Check verification phrase
        </button>
      </form>
    </section>
  );
}
