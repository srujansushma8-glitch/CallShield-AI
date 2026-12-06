"use client";

import React from "react";
import type { FamilyGroup, SafeWordOverview } from "@/types/api";

interface SafeWordFamilySelectorProps {
  families: FamilyGroup[];
  selectedFamilyId: string;
  overview: SafeWordOverview | null;
  onSelect: (familyId: string) => void;
}

export function SafeWordFamilySelector({
  families,
  selectedFamilyId,
  overview,
  onSelect,
}: SafeWordFamilySelectorProps) {
  return (
    <div className="cs-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
      <div className="space-y-2">
        <label
          htmlFor="sw-family-select"
          className="caption-3 block uppercase tracking-wider text-[var(--text-muted)]"
        >
          Active Family Group
        </label>
        <select
          id="sw-family-select"
          value={selectedFamilyId}
          onChange={(e) => onSelect(e.target.value)}
          className="cs-input body-5 min-h-[44px] rounded-xl px-4 py-2"
        >
          {families.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.current_user_role})
            </option>
          ))}
        </select>
      </div>

      {overview && (
        <div className="space-y-1 text-left sm:text-right">
          <p className="body-4 text-[var(--text-primary)]">
            Status:{" "}
            {overview.status.configured
              ? `Active (Version ${overview.status.version})`
              : "Not yet configured"}
          </p>
          {overview.status.hint && (
            <p className="caption-5 text-[var(--text-muted)]">
              Reminder hint: {overview.status.hint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
