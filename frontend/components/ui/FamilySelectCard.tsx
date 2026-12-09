"use client";

import React from "react";
import type { FamilyGroup } from "@/types/api";

interface FamilySelectCardProps {
  selectId: string;
  families: FamilyGroup[];
  selectedFamilyId: string;
  onSelect: (familyId: string) => void;
}

/**
 * Shared family group selector card used across family-scoped security modules.
 */
export function FamilySelectCard({
  selectId,
  families,
  selectedFamilyId,
  onSelect,
}: FamilySelectCardProps) {
  return (
    <section className="cs-card rounded-2xl p-5" aria-label="Select Family Group">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label htmlFor={selectId} className="body-4 text-[var(--text-primary)]">
          Active family group
        </label>
        <select
          id={selectId}
          value={selectedFamilyId}
          onChange={(e) => onSelect(e.target.value)}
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
  );
}
