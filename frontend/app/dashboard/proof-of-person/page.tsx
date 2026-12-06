"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  Eye,
  EyeSlash,
  Fingerprint,
  ShieldCheck,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { SafetyBanner } from "@/components/SafetyBanner";
import type {
  FamilyGroup,
  FamilyMember,
  ProofCodeMe,
  ProofHistoryListResponse,
  ProofRotateResponse,
  ProofVerifyResponse,
} from "@/types/api";

const AUTO_HIDE_SECONDS = 60;
const HISTORY_PAGE_SIZE = 10;

export default function ProofOfPersonPage() {
  const { user } = useAuth();
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  // My code state
  const [revealed, setRevealed] = useState(false);
  const [myCode, setMyCode] = useState<ProofCodeMe | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [autoHideRemaining, setAutoHideRemaining] = useState(0);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  // Verify form state
  const [targetMemberId, setTargetMemberId] = useState("");
  const [candidateCode, setCandidateCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<ProofVerifyResponse | null>(null);

  // History state
  const [history, setHistory] = useState<ProofHistoryListResponse | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyErr, setHistoryErr] = useState<string | null>(null);

  const refreshingRef = useRef(false);
  const autoHideRef = useRef(0);
  const stepRemRef = useRef(0);
  const revealEpochRef = useRef(0);

  const fetchFamilyMembersAndHistory = useCallback(async (fid: string, page: number) => {
    if (!fid) return;
    setHistoryLoading(true);
    setHistoryErr(null);
    try {
      const [memberList, historyData] = await Promise.all([
        apiRequest<FamilyMember[]>(`/api/families/${fid}/members`),
        apiRequest<ProofHistoryListResponse>(
          `/api/families/${fid}/proof/history?page=${page}&page_size=${HISTORY_PAGE_SIZE}`
        ),
      ]);
      setMembers(memberList);
      setHistory(historyData);
    } catch (err) {
      setHistoryErr(
        err instanceof ApiError ? err.detail : "Could not load family verification details."
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const fetchHistoryOnly = useCallback(async (fid: string, page: number) => {
    if (!fid) return;
    setHistoryLoading(true);
    setHistoryErr(null);
    try {
      const historyData = await apiRequest<ProofHistoryListResponse>(
        `/api/families/${fid}/proof/history?page=${page}&page_size=${HISTORY_PAGE_SIZE}`
      );
      setHistory(historyData);
    } catch (err) {
      setHistoryErr(err instanceof ApiError ? err.detail : "Could not load verification history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await apiRequest<FamilyGroup[]>("/api/families");
        if (!active) return;
        setFamilies(list);
        if (list.length > 0) {
          setSelectedFamilyId(list[0].id);
          await fetchFamilyMembersAndHistory(list[0].id, 1);
        }
      } catch (err) {
        if (active) {
          setLoadErr(err instanceof ApiError ? err.detail : "Could not load family groups.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchFamilyMembersAndHistory]);

  const fetchMyCode = useCallback(async (fid: string, expectedEpoch: number) => {
    if (!fid || refreshingRef.current) return;
    refreshingRef.current = true;
    setCodeLoading(true);
    setCodeErr(null);
    try {
      const data = await apiRequest<ProofCodeMe>(`/api/families/${fid}/proof/me`);
      if (expectedEpoch !== revealEpochRef.current) return;
      setMyCode(data);
      stepRemRef.current = data.seconds_remaining;
      setSecondsRemaining(data.seconds_remaining);
      setRevealed(true);
    } catch (err) {
      if (expectedEpoch === revealEpochRef.current) {
        setCodeErr(err instanceof ApiError ? err.detail : "Could not load your rotating code.");
        setRevealed(false);
      }
    } finally {
      setCodeLoading(false);
      refreshingRef.current = false;
    }
  }, []);

  // Countdown tick for code step refresh AND 60-second auto-hide
  useEffect(() => {
    if (!revealed || !selectedFamilyId) return;
    const activeEpoch = revealEpochRef.current;
    const timer = window.setInterval(() => {
      autoHideRef.current -= 1;
      if (autoHideRef.current <= 0) {
        revealEpochRef.current += 1;
        autoHideRef.current = 0;
        stepRemRef.current = 0;
        setRevealed(false);
        setMyCode(null);
        setSecondsRemaining(0);
        setAutoHideRemaining(0);
        setStatusMessage("Code hidden automatically after 60 seconds for your privacy.");
        return;
      }
      setAutoHideRemaining(autoHideRef.current);

      stepRemRef.current -= 1;
      if (stepRemRef.current <= 0) {
        stepRemRef.current = myCode?.step_seconds ?? 30;
        setSecondsRemaining(stepRemRef.current);
        void fetchMyCode(selectedFamilyId, activeEpoch);
      } else {
        setSecondsRemaining(stepRemRef.current);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [revealed, selectedFamilyId, fetchMyCode, myCode?.step_seconds]);

  const otherActiveMembers = members.filter(
    (m) => m.status === "active" && (!user || m.user_id !== user.id)
  );

  const activeTargetId = otherActiveMembers.some((m) => m.id === targetMemberId)
    ? targetMemberId
    : (otherActiveMembers[0]?.id ?? "");

  const handleSelectFamily = (nextId: string) => {
    revealEpochRef.current += 1;
    setSelectedFamilyId(nextId);
    setRevealed(false);
    setMyCode(null);
    setSecondsRemaining(0);
    setAutoHideRemaining(0);
    setVerifyResult(null);
    setVerifyErr(null);
    setStatusMessage("");
    setHistoryPage(1);
    void fetchFamilyMembersAndHistory(nextId, 1);
  };

  const handleRevealToggle = async () => {
    if (revealed) {
      revealEpochRef.current += 1;
      autoHideRef.current = 0;
      stepRemRef.current = 0;
      setRevealed(false);
      setMyCode(null);
      setSecondsRemaining(0);
      setAutoHideRemaining(0);
      setStatusMessage("Code hidden.");
      return;
    }
    const nextEpoch = revealEpochRef.current + 1;
    revealEpochRef.current = nextEpoch;
    autoHideRef.current = AUTO_HIDE_SECONDS;
    setAutoHideRemaining(AUTO_HIDE_SECONDS);
    setStatusMessage("Revealing your Proof-of-Person code for 60 seconds.");
    await fetchMyCode(selectedFamilyId, nextEpoch);
  };

  const handleRotate = async () => {
    if (!selectedFamilyId) return;
    setCodeErr(null);
    try {
      const res = await apiRequest<ProofRotateResponse>(
        `/api/families/${selectedFamilyId}/proof/rotate`,
        { method: "POST" }
      );
      setStatusMessage(res.message);
      if (revealed) {
        const nextEpoch = revealEpochRef.current + 1;
        revealEpochRef.current = nextEpoch;
        autoHideRef.current = AUTO_HIDE_SECONDS;
        setAutoHideRemaining(AUTO_HIDE_SECONDS);
        await fetchMyCode(selectedFamilyId, nextEpoch);
      }
    } catch (err) {
      setCodeErr(err instanceof ApiError ? err.detail : "Could not rotate your secret.");
    }
  };

  const handleVerifySubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setVerifyErr(null);
    setVerifyResult(null);
    if (!selectedFamilyId) return;
    if (!activeTargetId) {
      setVerifyErr("Please select a family member to verify.");
      return;
    }
    const cleaned = candidateCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setVerifyErr("Enter the 6-digit code read out by your family member.");
      return;
    }

    setVerifying(true);
    try {
      const res = await apiRequest<ProofVerifyResponse>(
        `/api/families/${selectedFamilyId}/proof/verify`,
        {
          method: "POST",
          body: JSON.stringify({ member_id: activeTargetId, code: cleaned }),
        }
      );
      setVerifyResult(res);
      setCandidateCode("");
      setHistoryPage(1);
      await fetchHistoryOnly(selectedFamilyId, 1);
    } catch (err) {
      setVerifyErr(err instanceof ApiError ? err.detail : "Verification request failed.");
    } finally {
      setVerifying(false);
    }
  };

  const totalPages = history ? Math.max(1, Math.ceil(history.total / history.page_size)) : 1;
  const stepSeconds = myCode?.step_seconds ?? 30;
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((secondsRemaining / stepSeconds) * 100))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading-4 text-[var(--text-primary)]">Proof of Person</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">
          Verify the person, not the voice. Each family member gets a rotating 6-digit code tied to
          their signed-in device session.
        </p>
      </div>

      <SafetyBanner
        title="What to do on a suspicious call"
        message="If someone calls claiming to be a relative, pause and ask them to open CALLSHIELD AI and read their live 6-digit Proof-of-Person code. A cloned voice cannot produce this rotating code. If they refuse or pressure you, hang up and call them back on a saved number."
      />

      {loadErr && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{loadErr}</span>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="space-y-6"
          aria-busy="true"
          aria-label="Loading Proof of Person"
        >
          <div className="cs-skeleton h-20 rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="cs-skeleton h-72 rounded-2xl" />
            <div className="cs-skeleton h-72 rounded-2xl" />
          </div>
        </div>
      ) : families.length === 0 ? (
        <div className="cs-card space-y-4 rounded-2xl p-8 text-center">
          <Fingerprint
            size={36}
            weight="bold"
            className="mx-auto text-[var(--accent-primary-hover)]"
            aria-hidden="true"
          />
          <h2 className="heading-5 text-[var(--text-primary)]">Create a family group first</h2>
          <p className="body-6 mx-auto max-w-md text-[var(--text-secondary)]">
            Proof-of-Person rotating codes work inside a private family group so members can verify
            each other live.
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
          <section className="cs-card rounded-2xl p-5" aria-label="Select Family Group">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="proof-family-select" className="body-4 text-[var(--text-primary)]">
                Active family group
              </label>
              <select
                id="proof-family-select"
                value={selectedFamilyId}
                onChange={(e) => handleSelectFamily(e.target.value)}
                className="cs-input body-5 min-h-[44px] rounded-xl px-3 py-2 sm:w-72"
              >
                {families.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* My Rotating Code Panel */}
            <section
              className="cs-card space-y-5 rounded-2xl p-6"
              aria-label="My Proof-of-Person Code"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
                  <Fingerprint
                    size={22}
                    weight="fill"
                    className="text-[var(--accent-link)]"
                    aria-hidden="true"
                  />
                  <span>My rotating code</span>
                </h2>
                <span className="caption-4 rounded-full border border-[var(--surface-border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text-secondary)]">
                  30s window
                </span>
              </div>

              <p className="body-6 text-[var(--text-secondary)]">
                Only reveal your code when a family member you trust asks you to verify yourself. It
                hides automatically after 60 seconds.
              </p>

              <div role="status" aria-live="polite" className="sr-only">
                {statusMessage}
              </div>

              {codeErr && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
                >
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="body-6">{codeErr}</span>
                </div>
              )}

              <div className="cs-card-elevated space-y-4 rounded-2xl p-5">
                {revealed && myCode ? (
                  <>
                    <div className="text-center">
                      <p className="caption-4 uppercase tracking-wider text-[var(--text-muted)]">
                        Current verification code
                      </p>
                      <p
                        className="font-mono-data mt-2 text-4xl font-bold tracking-[0.22em] text-[var(--text-primary)] sm:text-5xl"
                        aria-label={`Your code is ${myCode.code.split("").join(" ")}`}
                      >
                        {myCode.code.slice(0, 3)} {myCode.code.slice(3)}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock size={14} weight="bold" aria-hidden="true" />
                          <span>
                            Refreshes in{" "}
                            <strong className="font-mono-data text-[var(--text-primary)]">
                              {secondsRemaining}s
                            </strong>
                          </span>
                        </span>
                        <span className="font-mono-data text-[var(--text-muted)]">
                          Auto-hides in {autoHideRemaining}s
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Code refresh countdown"
                        aria-valuemin={0}
                        aria-valuemax={stepSeconds}
                        aria-valuenow={secondsRemaining}
                        className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-interactive)]"
                      >
                        <div
                          className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-4 text-center">
                    <p className="font-mono-data text-3xl font-semibold tracking-[0.25em] text-[var(--text-muted)]">
                      ••• •••
                    </p>
                    <p className="caption-2 mt-2 text-[var(--text-muted)]">
                      Code is hidden to protect against shoulder-surfing.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={handleRevealToggle}
                  disabled={codeLoading}
                  aria-expanded={revealed}
                  className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 disabled:opacity-60"
                >
                  {revealed ? (
                    <>
                      <EyeSlash size={18} weight="bold" aria-hidden="true" />
                      <span>Hide code</span>
                    </>
                  ) : (
                    <>
                      <Eye size={18} weight="bold" aria-hidden="true" />
                      <span>{codeLoading ? "Loading code..." : "Reveal my code"}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleRotate}
                  className="button-sm cs-glass-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2"
                >
                  <ArrowsClockwise size={18} weight="bold" aria-hidden="true" />
                  <span>Rotate code</span>
                </button>
              </div>
            </section>

            {/* Verify Relative's Code Panel */}
            <section
              className="cs-card space-y-5 rounded-2xl p-6"
              aria-label="Verify a Relative's Code"
            >
              <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
                <ShieldCheck
                  size={22}
                  weight="fill"
                  className="text-[var(--accent-teal)]"
                  aria-hidden="true"
                />
                <span>Verify a relative&apos;s code</span>
              </h2>

              <p className="body-6 text-[var(--text-secondary)]">
                Select the family member who claims to be calling you, and type the 6-digit code
                they read aloud from their app.
              </p>

              {verifyErr && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
                >
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="body-6">{verifyErr}</span>
                </div>
              )}

              {verifyResult && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`space-y-2 rounded-xl border p-4 ${
                    verifyResult.verified
                      ? "border-[var(--alert-success-border)] bg-[var(--alert-success-bg)] text-[var(--alert-success-text)]"
                      : "border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] text-[var(--alert-error-text)]"
                  }`}
                >
                  <div className="body-1 flex items-center gap-2">
                    {verifyResult.verified ? (
                      <CheckCircle size={20} weight="fill" aria-hidden="true" />
                    ) : (
                      <XCircle size={20} weight="bold" aria-hidden="true" />
                    )}
                    <span>
                      {verifyResult.verified
                        ? `Verified: ${verifyResult.member_display_name}`
                        : "Verification failed"}
                    </span>
                  </div>
                  <p className="body-6 text-[var(--text-secondary)]">{verifyResult.message}</p>
                </div>
              )}

              <form onSubmit={handleVerifySubmit} className="space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="proof-target-member"
                    className="body-4 block text-[var(--text-primary)]"
                  >
                    Family member claiming to call
                  </label>
                  <select
                    id="proof-target-member"
                    value={activeTargetId}
                    onChange={(e) => setTargetMemberId(e.target.value)}
                    disabled={otherActiveMembers.length === 0}
                    className="cs-input body-5 min-h-[48px] w-full rounded-xl px-3 py-2 disabled:opacity-60"
                  >
                    {otherActiveMembers.length > 0 ? (
                      otherActiveMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.display_name || m.invited_email}
                        </option>
                      ))
                    ) : (
                      <option value="">No other active family members yet</option>
                    )}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="proof-candidate-code"
                    className="body-4 block text-[var(--text-primary)]"
                  >
                    6-digit code they read out
                  </label>
                  <input
                    id="proof-candidate-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={candidateCode}
                    onChange={(e) =>
                      setCandidateCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="e.g. 482910"
                    className="cs-input font-mono-data body-3 min-h-[48px] w-full rounded-xl px-4 py-3 tracking-[0.2em]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifying || otherActiveMembers.length === 0}
                  className="button-md cs-glass-btn-primary min-h-[48px] w-full rounded-xl px-4 py-2 disabled:opacity-50"
                >
                  {verifying ? "Verifying..." : "Verify code"}
                </button>
              </form>
            </section>
          </div>

          {/* Verification History */}
          <section className="cs-card space-y-4 rounded-2xl p-6" aria-label="Verification History">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="title-2 text-[var(--text-primary)]">Recent verification history</h2>
              {history && history.total > 0 && (
                <p className="caption-5 text-[var(--text-muted)]">
                  Page {history.page} of {totalPages} ({history.total} total)
                </p>
              )}
            </div>

            {historyErr && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
              >
                <WarningCircle
                  size={20}
                  weight="bold"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="body-6">{historyErr}</span>
              </div>
            )}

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
                      onClick={() => {
                        const next = historyPage - 1;
                        setHistoryPage(next);
                        void fetchHistoryOnly(selectedFamilyId, next);
                      }}
                      className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={historyPage >= totalPages}
                      onClick={() => {
                        const next = historyPage + 1;
                        setHistoryPage(next);
                        void fetchHistoryOnly(selectedFamilyId, next);
                      }}
                      className="button-sm cs-btn-secondary min-h-[40px] rounded-xl px-4 py-2 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
