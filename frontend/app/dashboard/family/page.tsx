"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api, buildQueryString, getErrorMessage } from "@/lib/api";
import { useLocale } from "@/components/LocaleProvider";
import { AlertBanner } from "@/components/ui/AlertBanner";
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
  const { t } = useLocale();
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
    const query = buildQueryString({
      family_id: fid || undefined,
      page,
      page_size: INCIDENT_PAGE_SIZE,
    });
    const incList = await api.get<IncidentListResponse>(`/api/incidents${query}`);
    setIncidents(incList.items);
    setIncidentTotal(incList.total);
    setIncidentPage(incList.page);
  }, []);

  const loadFamilyDetail = useCallback(async (fid: string) => {
    if (!fid) {
      setDetail(null);
      return;
    }
    const query = buildQueryString({
      family_id: fid,
      page: 1,
      page_size: INCIDENT_PAGE_SIZE,
    });
    const [det, incList] = await Promise.all([
      api.get<FamilyDetailResponse>(`/api/families/${fid}`),
      api.get<IncidentListResponse>(`/api/incidents${query}`),
    ]);
    setDetail(det);
    setIncidents(incList.items);
    setIncidentTotal(incList.total);
    setIncidentPage(incList.page);
  }, []);

  const loadFamilies = useCallback(
    async (preferredFamilyId?: string) => {
      try {
        const list = await api.get<FamilyGroup[]>("/api/families");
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
      const created = await api.post<FamilyGroup>("/api/families", {
        name,
        description: description || null,
      });
      setSelectedFamilyId(created.id);
      setFeedback(`Family group "${created.name}" created.`);
      await loadFamilies(created.id);
      return true;
    } catch (err) {
      setError(getErrorMessage(err, "Could not create family group."));
      return false;
    }
  };

  const handleInvite = async (email: string, role: string): Promise<boolean> => {
    if (!selectedFamilyId) return false;
    setError(null);
    setFeedback(null);
    try {
      await api.post(`/api/families/${selectedFamilyId}/invite`, { email, role });
      setFeedback("Member invitation recorded.");
      await loadFamilyDetail(selectedFamilyId);
      return true;
    } catch (err) {
      setError(getErrorMessage(err, "Could not invite member."));
      return false;
    }
  };

  const handleAddContact = async (contact: TrustedContactInput): Promise<boolean> => {
    if (!selectedFamilyId) return false;
    setError(null);
    setFeedback(null);
    try {
      await api.post(`/api/families/${selectedFamilyId}/contacts`, contact);
      setFeedback("Trusted callback contact added.");
      await loadFamilyDetail(selectedFamilyId);
      return true;
    } catch (err) {
      setError(getErrorMessage(err, "Could not add trusted contact."));
      return false;
    }
  };

  const handleDeleteContact = async (contactId: string, name: string) => {
    if (!selectedFamilyId) return;
    setError(null);
    setFeedback(null);
    try {
      await api.delete(`/api/families/${selectedFamilyId}/contacts/${contactId}`);
      setFeedback(`Removed trusted contact "${name}".`);
      await loadFamilyDetail(selectedFamilyId);
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove trusted contact."));
    }
  };

  const handleCreateIncident = async (incident: IncidentInput): Promise<boolean> => {
    setError(null);
    setFeedback(null);
    try {
      await api.post("/api/incidents", {
        ...incident,
        family_id: selectedFamilyId || null,
      });
      setFeedback("Incident logged to your Family Trust Network.");
      await loadIncidents(selectedFamilyId, 1);
      return true;
    } catch (err) {
      setError(getErrorMessage(err, "Could not log incident."));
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
        <h1 className="heading-4 text-[var(--text-primary)]">{t("familyTitle")}</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">{t("familySubtitle")}</p>
      </div>

      {error && <AlertBanner variant="error" message={error} />}
      {feedback && <AlertBanner variant="success" message={feedback} />}

      <GlassTabs
        ariaLabel="Family Network Sections"
        idPrefix="family-sections"
        activeId={activePanelTab}
        onTabChange={setActivePanelTab}
        tabs={[
          { id: "all", label: t("familyTabAll") },
          { id: "contacts", label: t("familyTabContacts") },
          { id: "members", label: t("familyTabMembers") },
          { id: "incidents", label: t("familyTabIncidents") },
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
