"use client";

import React, { useState } from "react";
import { ShieldWarning } from "@phosphor-icons/react";
import type { Incident } from "@/types/api";
import { RiskBadge } from "@/components/RiskBadge";

export interface IncidentInput {
  title: string;
  description: string;
  channel: string;
  severity: string;
}

interface IncidentReportsPanelProps {
  incidents: Incident[];
  incidentPage: number;
  incidentTotal: number;
  pageSize: number;
  onCreate: (incident: IncidentInput) => Promise<boolean>;
  onPageChange: (page: number) => void;
}

export function IncidentReportsPanel({
  incidents,
  incidentPage,
  incidentTotal,
  pageSize,
  onCreate,
  onPageChange,
}: IncidentReportsPanelProps) {
  const [incTitle, setIncTitle] = useState("");
  const [incDesc, setIncDesc] = useState("");
  const [incChannel, setIncChannel] = useState("phone_call");
  const [incSeverity, setIncSeverity] = useState("high");

  const totalPages = Math.max(1, Math.ceil(incidentTotal / pageSize));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const created = await onCreate({
      title: incTitle,
      description: incDesc,
      channel: incChannel,
      severity: incSeverity,
    });
    if (created) {
      setIncTitle("");
      setIncDesc("");
    }
  };

  return (
    <section className="cs-card space-y-4 rounded-2xl p-6" aria-label="Incident Reports">
      <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
        <ShieldWarning
          size={20}
          weight="fill"
          className="text-[var(--accent-rose)]"
          aria-hidden="true"
        />
        <span>Family Incident Reports</span>
      </h2>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-2">
            <label htmlFor="inc-title" className="caption-1 block text-[var(--text-secondary)]">
              Incident title
            </label>
            <input
              id="inc-title"
              type="text"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Incident title (Example: Spoofed bank call)"
              required
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-4 py-2"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="inc-desc" className="caption-1 block text-[var(--text-secondary)]">
              Incident description
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Describe what happened and how it was verified..."
              required
              className="cs-input body-5 w-full rounded-xl p-3"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="inc-channel" className="caption-1 block text-[var(--text-secondary)]">
                Incident channel
              </label>
              <select
                id="inc-channel"
                value={incChannel}
                onChange={(e) => setIncChannel(e.target.value)}
                className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
              >
                <option value="phone_call">Phone Call</option>
                <option value="voice_message">Voice Message</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="space-y-2">
              <label
                htmlFor="inc-severity"
                className="caption-1 block text-[var(--text-secondary)]"
              >
                Incident severity
              </label>
              <select
                id="inc-severity"
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value)}
                className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="button-sm cs-btn-secondary min-h-[44px] w-full rounded-xl px-3 py-2 text-[var(--accent-rose)] hover:border-[var(--border-crit)]"
          >
            Log Incident Report
          </button>
        </form>

        <div className="space-y-3">
          {incidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 text-center">
              <p className="body-6 text-[var(--text-secondary)]">No incident reports logged yet.</p>
            </div>
          ) : (
            <>
              {incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="body-4 text-[var(--text-primary)]">{inc.title}</strong>
                    <RiskBadge category={inc.severity} />
                  </div>
                  <p className="caption-2 mt-1 text-[var(--text-secondary)]">{inc.description}</p>
                </div>
              ))}
              {incidentTotal > pageSize && (
                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    disabled={incidentPage <= 1}
                    onClick={() => onPageChange(incidentPage - 1)}
                    className="button-sm cs-btn-secondary min-h-[40px] rounded-lg px-3 py-2 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="font-mono-data caption-5 text-[var(--text-muted)]">
                    Page {incidentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={incidentPage >= totalPages}
                    onClick={() => onPageChange(incidentPage + 1)}
                    className="button-sm cs-btn-secondary min-h-[40px] rounded-lg px-3 py-2 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
