"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle, GraduationCap, Trophy, WarningCircle, XCircle } from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import type { DrillAttemptResult, DrillProgress, DrillScenario } from "@/types/api";

export default function FutureDrillsPage() {
  const [scenarios, setScenarios] = useState<DrillScenario[]>([]);
  const [progress, setProgress] = useState<DrillProgress | null>(null);
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [activeScenario, setActiveScenario] = useState<DrillScenario | null>(null);
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [attemptResult, setAttemptResult] = useState<DrillAttemptResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [list, prog] = await Promise.all([
        apiRequest<DrillScenario[]>("/api/drills"),
        apiRequest<DrillProgress>("/api/drills/progress"),
      ]);
      setScenarios(list);
      setProgress(prog);
      if (list.length > 0 && !activeScenario) {
        setActiveScenario(list[0]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not load training drills.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [list, prog] = await Promise.all([
          apiRequest<DrillScenario[]>("/api/drills"),
          apiRequest<DrillProgress>("/api/drills/progress"),
        ]);
        if (active) {
          setScenarios(list);
          setProgress(prog);
          if (list.length > 0) {
            setActiveScenario(list[0]);
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.detail : "Could not load training drills.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filtered =
    difficultyFilter === "all"
      ? scenarios
      : scenarios.filter((s) => s.difficulty === difficultyFilter);

  const handleSubmitAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeScenario || !selectedOption) {
      setError("Please select a safety response option before submitting.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<DrillAttemptResult>(`/api/drills/${activeScenario.id}/attempt`, {
        method: "POST",
        body: JSON.stringify({ selected_option_id: selectedOption }),
      });
      setAttemptResult(res);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not submit your drill response.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="heading-4 text-[var(--text-primary)]">Future Drills</h1>
          <p className="body-6 mt-1 text-[var(--text-secondary)]">
            Interactive simulated impersonation exercises. These are practice drills, not real
            incidents.
          </p>
        </div>

        {progress && (
          <div className="cs-card flex items-center gap-4 rounded-2xl px-4 py-3">
            <Trophy
              size={24}
              weight="fill"
              className="text-[var(--accent-teal)]"
              aria-hidden="true"
            />
            <div>
              <p className="caption-3 uppercase tracking-wider text-[var(--text-muted)]">
                Training Score
              </p>
              <p className="font-mono-data title-2 text-[var(--text-primary)]">
                {progress.total_points_earned} / {progress.max_possible_points} pts (
                {progress.completion_percent}%)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Difficulty Filters */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter drills by difficulty">
        {["all", "beginner", "intermediate", "advanced"].map((diff) => (
          <button
            key={diff}
            type="button"
            aria-pressed={difficultyFilter === diff}
            onClick={() => setDifficultyFilter(diff)}
            className={`button-sm min-h-[44px] rounded-xl border px-3 py-2 capitalize transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
              difficultyFilter === diff
                ? "border-[var(--accent-primary-hover)] bg-[var(--surface-interactive)] text-[var(--text-primary)]"
                : "border-[var(--surface-border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--surface-interactive)]"
            }`}
          >
            {diff}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{error}</span>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="grid gap-6 lg:grid-cols-12"
          aria-busy="true"
          aria-label="Loading drill scenarios"
        >
          <div className="space-y-3 lg:col-span-5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="cs-skeleton h-24 rounded-2xl" />
            ))}
          </div>
          <div className="cs-skeleton h-96 rounded-2xl lg:col-span-7" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Scenario List */}
          <div className="space-y-3 lg:col-span-5">
            {filtered.map((sc) => {
              const active = activeScenario?.id === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    setActiveScenario(sc);
                    setSelectedOption("");
                    setAttemptResult(null);
                    setError(null);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
                    active
                      ? "border-[var(--accent-primary-hover)] bg-[var(--surface-elevated)]"
                      : "border-[var(--surface-border)] bg-[var(--surface-card)] hover:border-[var(--surface-border-strong)] hover:bg-[var(--surface-elevated)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="caption-3 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-interactive)] px-3 py-1 capitalize text-[var(--accent-teal)]">
                      {sc.difficulty}
                    </span>
                    <span className="font-mono-data caption-4 inline-flex items-center gap-2 text-[var(--text-muted)]">
                      {sc.completed && (
                        <CheckCircle
                          size={14}
                          weight="fill"
                          className="text-[var(--accent-teal)]"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {sc.completed
                          ? `Completed • ${sc.best_points}/${sc.max_points} pts`
                          : `${sc.max_points} pts`}
                      </span>
                    </span>
                  </div>
                  <h2 className="title-3 mt-3 text-[var(--text-primary)]">{sc.title}</h2>
                  <p className="caption-5 mt-1 text-[var(--text-muted)]">{sc.category}</p>
                </button>
              );
            })}
          </div>

          {/* Active Scenario Player */}
          <section
            className="cs-card space-y-6 rounded-2xl p-6 lg:col-span-7"
            aria-label="Drill Scenario Simulation"
          >
            {!activeScenario ? (
              <p className="body-6 text-[var(--text-muted)]">
                Select a scenario from the list to begin training.
              </p>
            ) : (
              <>
                <div className="space-y-2 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
                  <div className="caption-3 flex items-center gap-2 uppercase tracking-wider text-[var(--accent-link)]">
                    <GraduationCap size={16} weight="fill" aria-hidden="true" />
                    <span>Simulated Training Exercise • {activeScenario.difficulty}</span>
                  </div>
                  <h2 className="heading-6 text-[var(--text-primary)]">{activeScenario.title}</h2>
                  <p className="body-6 text-[var(--text-secondary)]">
                    {activeScenario.introduction}
                  </p>
                </div>

                <div className="space-y-3">
                  <h3 className="caption-3 uppercase tracking-wider text-[var(--text-muted)]">
                    Simulated Conversation
                  </h3>
                  {activeScenario.simulated_conversation.map((turn, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-4"
                    >
                      <p className="caption-3 text-[var(--accent-amber)]">{turn.speaker}</p>
                      <p className="body-3 mt-1 text-[var(--text-primary)]">
                        &ldquo;{turn.line}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSubmitAttempt} className="space-y-4">
                  <fieldset className="space-y-3">
                    <legend className="title-3 text-[var(--text-primary)]">
                      How should you respond?
                    </legend>
                    {activeScenario.options.map((opt) => (
                      <label
                        key={opt.id}
                        className={`body-5 flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          selectedOption === opt.id
                            ? "border-[var(--accent-primary-hover)] bg-[var(--surface-interactive)] text-[var(--text-primary)]"
                            : "border-[var(--surface-border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:border-[var(--surface-border-strong)]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="drill-option"
                          value={opt.id}
                          checked={selectedOption === opt.id}
                          onChange={() => setSelectedOption(opt.id)}
                          className="mt-1 h-4 w-4 text-[var(--accent-primary)]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </fieldset>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="button-md cs-glass-btn-primary min-h-[48px] w-full rounded-xl px-3 py-2 disabled:opacity-60"
                  >
                    {submitting ? "Evaluating response..." : "Submit safety decision"}
                  </button>
                </form>

                {attemptResult && (
                  <div
                    role="status"
                    className={`space-y-3 rounded-xl border p-6 ${
                      attemptResult.is_correct
                        ? "border-[var(--alert-success-border)] bg-[var(--alert-success-bg)] text-[var(--alert-success-text)]"
                        : "border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] text-[var(--alert-error-text)]"
                    }`}
                  >
                    <div className="body-1 flex items-center gap-2">
                      {attemptResult.is_correct ? (
                        <CheckCircle size={20} weight="fill" aria-hidden="true" />
                      ) : (
                        <XCircle size={20} weight="fill" aria-hidden="true" />
                      )}
                      <span>{attemptResult.feedback}</span>
                    </div>
                    <p className="body-6 text-[var(--text-primary)]">
                      <strong>Correct Safety Procedure:</strong> {attemptResult.correct_procedure}
                    </p>
                    <p className="body-6 text-[var(--text-secondary)]">
                      <strong>Why This Matters:</strong> {attemptResult.explanation}
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
