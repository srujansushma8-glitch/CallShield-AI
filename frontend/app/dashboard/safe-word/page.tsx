"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Key } from "@phosphor-icons/react";
import { apiRequest } from "@/lib/api";
import type { FamilyGroup, SafeWordOverview } from "@/types/api";
import { SafetyBanner } from "@/components/SafetyBanner";
import { SafeWordFamilySelector } from "@/components/safe-word/SafeWordFamilySelector";
import { SafeWordVerifyPanel } from "@/components/safe-word/SafeWordVerifyPanel";
import { SafeWordManagePanel } from "@/components/safe-word/SafeWordManagePanel";
import { VerificationHistoryPanel } from "@/components/safe-word/VerificationHistoryPanel";

export default function SafeWordProtocolPage() {
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [overview, setOverview] = useState<SafeWordOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async (fid: string) => {
    if (!fid) return;
    const ov = await apiRequest<SafeWordOverview>(`/api/families/${fid}/safe-word`);
    setOverview(ov);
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
          await loadOverview(list[0].id);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadOverview]);

  const selectedFamily = families.find((f) => f.id === selectedFamilyId);
  const isAdmin = selectedFamily?.current_user_role === "admin";

  const refreshOverview = useCallback(async () => {
    await loadOverview(selectedFamilyId);
  }, [loadOverview, selectedFamilyId]);

  const handleSelectFamily = (nextId: string) => {
    setSelectedFamilyId(nextId);
    void loadOverview(nextId);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading-4 text-[var(--text-primary)]">Safe Word Protocol</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">
          Establish a private family verification phrase stored strictly as a keyed server hash with
          brute force cooldown protection.
        </p>
      </div>

      <SafetyBanner
        title="Important safety rule: a safe phrase is not proof of identity"
        message="A safe phrase or challenge answer may be overheard, stolen, coerced, or compromised. Even if a caller passes a check, always confirm via an independent callback to a previously saved number."
      />

      {loading ? (
        <div
          role="status"
          className="space-y-6"
          aria-busy="true"
          aria-label="Loading safe word protocol"
        >
          <div className="cs-skeleton h-20 rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="cs-skeleton h-80 rounded-2xl" />
            <div className="cs-skeleton h-80 rounded-2xl" />
          </div>
        </div>
      ) : families.length === 0 ? (
        <div className="cs-card space-y-4 rounded-2xl p-8 text-center">
          <Key
            size={36}
            weight="bold"
            className="mx-auto text-[var(--accent-primary-hover)]"
            aria-hidden="true"
          />
          <h2 className="heading-5 text-[var(--text-primary)]">Create a family group first</h2>
          <p className="body-6 mx-auto max-w-md text-[var(--text-secondary)]">
            Safe phrases and challenge questions belong to a private family trust group. Create your
            family group to begin.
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
          <SafeWordFamilySelector
            families={families}
            selectedFamilyId={selectedFamilyId}
            overview={overview}
            onSelect={handleSelectFamily}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <SafeWordVerifyPanel
              selectedFamilyId={selectedFamilyId}
              overview={overview}
              onRefresh={refreshOverview}
            />
            <SafeWordManagePanel
              selectedFamilyId={selectedFamilyId}
              overview={overview}
              isAdmin={Boolean(isAdmin)}
              onRefresh={refreshOverview}
            />
          </div>

          <VerificationHistoryPanel overview={overview} />
        </>
      )}
    </div>
  );
}
