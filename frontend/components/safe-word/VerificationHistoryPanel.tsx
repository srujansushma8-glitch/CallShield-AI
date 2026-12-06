"use client";

import React from "react";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import type { SafeWordOverview } from "@/types/api";

export function VerificationHistoryPanel({ overview }: { overview: SafeWordOverview | null }) {
  return (
    <section className="cs-card rounded-2xl p-6" aria-label="Verification Attempt History">
      <h2 className="title-2 mb-4 text-[#FFFFFF]">Recent Verification Attempts</h2>
      {!overview || overview.recent_attempts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#313131] bg-[#1F1F1F] p-6 text-center">
          <p className="body-6 text-[#D4D4D8]">
            No verification attempts recorded for this family yet.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {overview.recent_attempts.map((att) => (
            <li
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`caption-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 ${
                      att.success
                        ? "border-[#14B8A6] bg-[#181818] text-[#5EEAD4]"
                        : "border-[#E11D48] bg-[#1F1F1F] text-[#FDA4AF]"
                    }`}
                  >
                    {att.success ? (
                      <CheckCircle size={14} weight="fill" aria-hidden="true" />
                    ) : (
                      <XCircle size={14} weight="fill" aria-hidden="true" />
                    )}
                    <span>{att.success ? "Matched" : "Failed"}</span>
                  </span>
                  <span className="body-4 text-[#FFFFFF]">{att.method.replace(/_/g, " ")}</span>
                </div>
                {att.failure_reason && (
                  <p className="caption-5 mt-1 text-[#A1A1AA]">{att.failure_reason}</p>
                )}
              </div>
              <time className="font-mono-data caption-5 text-[#A1A1AA]" dateTime={att.created_at}>
                {new Date(att.created_at).toLocaleString()}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
