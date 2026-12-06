"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import type {
  FamilyDetailResponse,
  FamilyGroup,
  Incident,
  IncidentListResponse,
} from "@/types/api";
import { FamilyGroupsPanel } from "@/components/family/FamilyGroupsPanel";
import {
  TrustedContactsPanel,
  type TrustedContactInput,
} from "@/components/family/TrustedContactsPanel";
import { FamilyMembersPanel } from "@/components/family/FamilyMembersPanel";
import { IncidentReportsPanel, type IncidentInput } from "@/components/family/IncidentReportsPanel";
import { GlassTabs } from "@/components/ui/GlassTabs";

const INCIDENT_PAGE_SIZE = 10;

export default function FamilyNetworkPage() {
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [detail, setDetail] = useState<FamilyDetailResponse | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentPage, setIncidentPage] = useState(1);
  const [incidentTotal, setIncidentTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activePanelTab, setActivePanelTab] = useState("all");

  const loadIncidents = useCallback(async (fid: string, page: number) => {
    const query = fid
      ? `/api/incidents?family_id=${fid}&page=${page}&page_size=${INCIDENT_PAGE_SIZE}`
      : `/api/incidents?page=${page}&page_size=${INCIDENT_PAGE_SIZE}`;
    const incList = await apiRequest<IncidentListResponse>(query);
    setIncidents(incList.items);
    setIncidentTotal(incList.total);
    setIncidentPage(incList.page);
  }, []);

  const loadFamilyDetail = useCallback(async (fid: string) => {
    if (!fid) {
      setDetail(null);
      return;
    }
    const [det, incList] = await Promise.all([
      apiRequest<FamilyDetailResponse>(`/api/families/${fid}`),
      apiRequest<IncidentListResponse>(
        `/api/incidents?family_id=${fid}&page=1&page_size=${INCIDENT_PAGE_SIZE}`
      ),
    ]);
    setDetail(det);
    setIncidents(incList.items);
    setIncidentTotal(incList.total);
    setIncidentPage(incList.page);
  }, []);

  const loadFamilies = useCallback(
    async (preferredFamilyId?: string) => {
      try {
        const list = await apiRequest<FamilyGroup[]>("/api/families");
        setFamilies(list);
        if (list.length > 0) {
          const target = preferredFamilyId || selectedFamilyId || list[0].id;
          setSelectedFamilyId(target);
          await loadFamilyDetail(target);
        } else {
          await loadIncidents("", 1);
        }
      } finally {
        setLoading(false);
      }
    },
    [loadFamilyDetail, loadIncidents, selectedFamilyId]
  );

  useEffect(() => {
    void loadFamilies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateFamily = async (name: string, description: string): Promise<boolean> => {
    setError(null);
    setFeedback(null);
    if (name.trim().length < 2) {
      setError("Family group name must be at least 2 characters.");
      return false;
    }
    try {
      const created = await apiRequest<FamilyGroup>("/api/families", {
        method: "POST",
        body: JSON.stringify({ name, description: description || null }),
      });
      setSelectedFamilyId(created.id);
      setFeedback(`Family group "${created.name}" created.`);
      await loadFamilies(created.id);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not create family group.");
      return false;
    }
  };

  const handleInvite = async (email: string, role: string): Promise<boolean> => {
    if (!selectedFamilyId) return false;
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/families/${selectedFamilyId}/invite`, {
        method: "POST",
        body: JSON.stringify({ email, role }),
      });
      setFeedback("Member invitation recorded.");
      await loadFamilyDetail(selectedFamilyId);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not invite member.");
      return false;
    }
  };

  const handleAddContact = async (contact: TrustedContactInput): Promise<boolean> => {
    if (!selectedFamilyId) return false;
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/families/${selectedFamilyId}/contacts`, {
        method: "POST",
        body: JSON.stringify(contact),
      });
      setFeedback("Trusted callback contact added.");
      await loadFamilyDetail(selectedFamilyId);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not add trusted contact.");
      return false;
    }
  };

  const handleDeleteContact = async (contactId: string, name: string) => {
    if (!selectedFamilyId) return;
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/families/${selectedFamilyId}/contacts/${contactId}`, {
        method: "DELETE",
      });
      setFeedback(`Removed trusted contact "${name}".`);
      await loadFamilyDetail(selectedFamilyId);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not remove trusted contact.");
    }
  };

  const handleCreateIncident = async (incident: IncidentInput): Promise<boolean> => {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest("/api/incidents", {
        method: "POST",
        body: JSON.stringify({
          ...incident,
          family_id: selectedFamilyId || null,
        }),
      });
      setFeedback("Incident logged to your Family Trust Network.");
      await loadIncidents(selectedFamilyId, 1);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not log incident.");
      return false;
    }
  };

  const handleSelectFamily = (familyId: string) => {
    setSelectedFamilyId(familyId);
    void loadFamilyDetail(familyId);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading-4 text-[var(--text-primary)]">Family Trust Network</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">
          Manage your household or small business verification circle, trusted callback numbers, and
          incident reports.
        </p>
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
      {feedback && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-[var(--alert-success-border)] bg-[var(--alert-success-bg)] p-4 text-[var(--alert-success-text)]"
        >
          <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{feedback}</span>
        </div>
      )}

      <GlassTabs
        ariaLabel="Family Network Sections"
        idPrefix="family-sections"
        activeId={activePanelTab}
        onTabChange={setActivePanelTab}
        tabs={[
          { id: "all", label: "All Panels" },
          { id: "contacts", label: "Contacts" },
          { id: "members", label: "Members" },
          { id: "incidents", label: "Incidents" },
        ]}
      />

      <div
        role="tabpanel"
        id="family-sections-panel-all"
        aria-labelledby={`family-sections-tab-${activePanelTab}`}
        className="space-y-6"
      >
        {(activePanelTab === "all" ||
          activePanelTab === "contacts" ||
          activePanelTab === "members") && (
          <FamilyGroupsPanel
            families={families}
            selectedFamilyId={selectedFamilyId}
            detail={detail}
            loading={loading}
            onCreate={handleCreateFamily}
            onSelect={handleSelectFamily}
          />
        )}

        {detail &&
          (activePanelTab === "all" ||
            activePanelTab === "contacts" ||
            activePanelTab === "members") && (
            <div className="grid gap-6 lg:grid-cols-2">
              {(activePanelTab === "all" || activePanelTab === "contacts") && (
                <TrustedContactsPanel
                  detail={detail}
                  onAdd={handleAddContact}
                  onDelete={(contactId, name) => void handleDeleteContact(contactId, name)}
                />
              )}
              {(activePanelTab === "all" || activePanelTab === "members") && (
                <FamilyMembersPanel detail={detail} onInvite={handleInvite} />
              )}
            </div>
          )}

        {(activePanelTab === "all" || activePanelTab === "incidents") && (
          <IncidentReportsPanel
            incidents={incidents}
            incidentPage={incidentPage}
            incidentTotal={incidentTotal}
            pageSize={INCIDENT_PAGE_SIZE}
            onCreate={handleCreateIncident}
            onPageChange={(page) => void loadIncidents(selectedFamilyId, page)}
          />
        )}
      </div>
    </div>
  );
}
