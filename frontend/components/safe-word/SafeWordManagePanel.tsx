"use client";

import React, { useState } from "react";
import { ArrowsClockwise, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import type { SafeWordOverview } from "@/types/api";

interface SafeWordManagePanelProps {
  selectedFamilyId: string;
  overview: SafeWordOverview | null;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function SafeWordManagePanel({
  selectedFamilyId,
  overview,
  isAdmin,
  onRefresh,
}: SafeWordManagePanelProps) {
  const [safePhrase, setSafePhrase] = useState("");
  const [phraseHint, setPhraseHint] = useState("");
  const [phraseMsg, setPhraseMsg] = useState<string | null>(null);
  const [phraseErr, setPhraseErr] = useState<string | null>(null);
  const [questionText, setQuestionText] = useState("");
  const [questionAnswer, setQuestionAnswer] = useState("");

  const configured = overview?.status.configured ?? false;

  const handleSetOrRotatePhrase = async (event: React.FormEvent) => {
    event.preventDefault();
    setPhraseErr(null);
    setPhraseMsg(null);
    if (!selectedFamilyId) return;
    if (safePhrase.trim().length < 4) {
      setPhraseErr("Safe phrase must be at least 4 characters long.");
      return;
    }

    try {
      const endpoint = configured
        ? `/api/families/${selectedFamilyId}/safe-word/rotate`
        : `/api/families/${selectedFamilyId}/safe-word`;
      const body = configured
        ? { new_safe_phrase: safePhrase, hint: phraseHint || null }
        : { safe_phrase: safePhrase, hint: phraseHint || null };

      await apiRequest(endpoint, { method: "POST", body: JSON.stringify(body) });
      setSafePhrase("");
      setPhraseHint("");
      setPhraseMsg(configured ? "Safe phrase rotated securely." : "Safe phrase saved securely.");
      await onRefresh();
    } catch (err) {
      setPhraseErr(
        err instanceof ApiError ? err.detail : "Could not save safe phrase. Please try again."
      );
    }
  };

  const handleAddChallenge = async (event: React.FormEvent) => {
    event.preventDefault();
    setPhraseErr(null);
    setPhraseMsg(null);
    if (!selectedFamilyId) return;
    if (questionText.trim().length < 5 || questionAnswer.trim().length < 2) {
      setPhraseErr("Please enter a question and expected answer.");
      return;
    }
    try {
      await apiRequest(`/api/families/${selectedFamilyId}/challenge-questions`, {
        method: "POST",
        body: JSON.stringify({ question_text: questionText, answer: questionAnswer }),
      });
      setQuestionText("");
      setQuestionAnswer("");
      setPhraseMsg("Challenge question added securely.");
      await onRefresh();
    } catch (err) {
      setPhraseErr(err instanceof ApiError ? err.detail : "Could not add challenge question.");
    }
  };

  return (
    <section
      className="cs-card space-y-6 rounded-2xl p-6"
      aria-label="Manage Safe Phrase and Challenge Questions"
    >
      <h2 className="title-2 flex items-center gap-2 text-[#FFFFFF]">
        <ArrowsClockwise size={22} weight="bold" className="text-[#3B82F6]" aria-hidden="true" />
        <span>{configured ? "Rotate Family Safe Phrase" : "Establish Family Safe Phrase"}</span>
      </h2>

      {phraseErr && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#E11D48] bg-[#1F1F1F] p-4 text-[#FDA4AF]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{phraseErr}</span>
        </div>
      )}
      {phraseMsg && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-[#14B8A6] bg-[#1F1F1F] p-4 text-[#5EEAD4]"
        >
          <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{phraseMsg}</span>
        </div>
      )}

      {!isAdmin ? (
        <p className="body-6 text-[#D4D4D8]">
          Only a family administrator can set or rotate the safe phrase and challenge questions.
        </p>
      ) : (
        <div className="space-y-6">
          <form onSubmit={handleSetOrRotatePhrase} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="new-safe-phrase" className="body-4 block text-[#FFFFFF]">
                {configured ? "New Safe Phrase (Replaces Current)" : "Private Safe Phrase"}
              </label>
              <input
                id="new-safe-phrase"
                type="password"
                value={safePhrase}
                onChange={(e) => setSafePhrase(e.target.value)}
                placeholder="Example: copper mountain maple"
                className="cs-input body-3 min-h-[48px] w-full rounded-xl px-4 py-3"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="phrase-hint" className="body-4 block text-[#FFFFFF]">
                Optional Memory Hint
              </label>
              <input
                id="phrase-hint"
                type="text"
                value={phraseHint}
                onChange={(e) => setPhraseHint(e.target.value)}
                placeholder="Never write the actual phrase here"
                className="cs-input body-5 min-h-[44px] w-full rounded-xl px-4 py-2"
              />
            </div>
            <button
              type="submit"
              className="button-md cs-btn-primary min-h-[48px] w-full rounded-xl px-3 py-2"
            >
              {configured ? "Rotate safe phrase" : "Save safe phrase"}
            </button>
          </form>

          <form
            onSubmit={handleAddChallenge}
            className="space-y-4 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4"
          >
            <h3 className="title-3 text-[#FFFFFF]">Add Challenge Question</h3>
            <div className="space-y-2">
              <label htmlFor="cq-question" className="caption-1 block text-[#D4D4D8]">
                Question
              </label>
              <input
                id="cq-question"
                type="text"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Where did we spend Thanksgiving 2022?"
                className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="cq-answer" className="caption-1 block text-[#D4D4D8]">
                Expected Answer (Stored Hashed)
              </label>
              <input
                id="cq-answer"
                type="password"
                value={questionAnswer}
                onChange={(e) => setQuestionAnswer(e.target.value)}
                placeholder="Enter expected answer"
                className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="button-sm cs-btn-secondary min-h-[44px] w-full rounded-xl px-3 py-2"
            >
              Save challenge question
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
