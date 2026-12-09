"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Fingerprint } from "@phosphor-icons/react";
import { api, buildQueryString, getErrorMessage } from "@/lib/api";
import { validateSixDigitCode } from "@/lib/validation";
import { useAuth } from "@/hooks/useAuth";
import { useFamilySelection } from "@/hooks/useFamilySelection";
import { SafetyBanner } from "@/components/SafetyBanner";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { FamilySelectCard } from "@/components/ui/FamilySelectCard";
import { MyProofCodeCard } from "@/components/proof-of-person/MyProofCodeCard";
import { VerifyMemberCodeCard } from "@/components/proof-of-person/VerifyMemberCodeCard";
import { ProofHistoryCard } from "@/components/proof-of-person/ProofHistoryCard";
import type {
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
  const [members, setMembers] = useState<FamilyMember[]>([]);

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

  const fetchFamilyMembersAndHistory = useCallback(async (fid: string, page = 1) => {
    if (!fid) return;
    setHistoryLoading(true);
    setHistoryErr(null);
    const query = buildQueryString({ page, page_size: HISTORY_PAGE_SIZE });
    try {
      const [memberList, historyData] = await Promise.all([
        api.get<FamilyMember[]>(`/api/families/${fid}/members`),
        api.get<ProofHistoryListResponse>(`/api/families/${fid}/proof/history${query}`),
      ]);
      setMembers(memberList);
      setHistory(historyData);
    } catch (err) {
      setHistoryErr(getErrorMessage(err, "Could not load family verification details."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const fetchHistoryOnly = useCallback(async (fid: string, page: number) => {
    if (!fid) return;
    setHistoryLoading(true);
    setHistoryErr(null);
    const query = buildQueryString({ page, page_size: HISTORY_PAGE_SIZE });
    try {
      const historyData = await api.get<ProofHistoryListResponse>(
        `/api/families/${fid}/proof/history${query}`
      );
      setHistory(historyData);
    } catch (err) {
      setHistoryErr(getErrorMessage(err, "Could not load verification history."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const onInitialFamily = useCallback(
    (fid: string) => fetchFamilyMembersAndHistory(fid, 1),
    [fetchFamilyMembersAndHistory]
  );

  const { families, selectedFamilyId, setSelectedFamilyId, loading, loadError } =
    useFamilySelection(onInitialFamily);

  const fetchMyCode = useCallback(async (fid: string, expectedEpoch: number) => {
    if (!fid || refreshingRef.current) return;
    refreshingRef.current = true;
    setCodeLoading(true);
    setCodeErr(null);
    try {
      const data = await api.get<ProofCodeMe>(`/api/families/${fid}/proof/me`);
      if (expectedEpoch !== revealEpochRef.current) return;
      setMyCode(data);
      stepRemRef.current = data.seconds_remaining;
      setSecondsRemaining(data.seconds_remaining);
      setRevealed(true);
    } catch (err) {
      if (expectedEpoch === revealEpochRef.current) {
        setCodeErr(getErrorMessage(err, "Could not load your rotating code."));
        setRevealed(false);
      }
    } finally {
      setCodeLoading(false);
      refreshingRef.current = false;
    }
  }, []);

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

  const resetRevealState = () => {
    revealEpochRef.current += 1;
    autoHideRef.current = 0;
    stepRemRef.current = 0;
    setRevealed(false);
    setMyCode(null);
    setSecondsRemaining(0);
    setAutoHideRemaining(0);
  };

  const handleSelectFamily = (nextId: string) => {
    resetRevealState();
    setSelectedFamilyId(nextId);
    setVerifyResult(null);
    setVerifyErr(null);
    setStatusMessage("");
    setHistoryPage(1);
    void fetchFamilyMembersAndHistory(nextId, 1);
  };

  const handleRevealToggle = async () => {
    if (revealed) {
      resetRevealState();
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
      const res = await api.post<ProofRotateResponse>(
        `/api/families/${selectedFamilyId}/proof/rotate`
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
      setCodeErr(getErrorMessage(err, "Could not rotate your secret."));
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
    const codeValidationErr = validateSixDigitCode(candidateCode);
    if (codeValidationErr) {
      setVerifyErr(codeValidationErr);
      return;
    }

    setVerifying(true);
    try {
      const res = await api.post<ProofVerifyResponse>(
        `/api/families/${selectedFamilyId}/proof/verify`,
        { member_id: activeTargetId, code: candidateCode.trim() }
      );
      setVerifyResult(res);
      setCandidateCode("");
      setHistoryPage(1);
      await fetchHistoryOnly(selectedFamilyId, 1);
    } catch (err) {
      setVerifyErr(getErrorMessage(err, "Verification request failed."));
    } finally {
      setVerifying(false);
    }
  };

  const handleHistoryPageChange = (nextPage: number) => {
    setHistoryPage(nextPage);
    void fetchHistoryOnly(selectedFamilyId, nextPage);
  };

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

      {loadError && <AlertBanner variant="error" message={loadError} />}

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
          <FamilySelectCard
            selectId="proof-family-select"
            families={families}
            selectedFamilyId={selectedFamilyId}
            onSelect={handleSelectFamily}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <MyProofCodeCard
              revealed={revealed}
              myCode={myCode}
              secondsRemaining={secondsRemaining}
              autoHideRemaining={autoHideRemaining}
              codeLoading={codeLoading}
              codeErr={codeErr}
              statusMessage={statusMessage}
              onRevealToggle={handleRevealToggle}
              onRotate={handleRotate}
            />
            <VerifyMemberCodeCard
              otherActiveMembers={otherActiveMembers}
              activeTargetId={activeTargetId}
              candidateCode={candidateCode}
              verifying={verifying}
              verifyErr={verifyErr}
              verifyResult={verifyResult}
              onTargetChange={setTargetMemberId}
              onCodeChange={setCandidateCode}
              onSubmit={handleVerifySubmit}
            />
          </div>

          <ProofHistoryCard
            history={history}
            historyPage={historyPage}
            historyLoading={historyLoading}
            historyErr={historyErr}
            onPageChange={handleHistoryPageChange}
          />
        </>
      )}
    </div>
  );
}
