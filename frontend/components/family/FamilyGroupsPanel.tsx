"use client";

import React, { useState } from "react";
import { Plus, UsersThree } from "@phosphor-icons/react";
import type { FamilyDetailResponse, FamilyGroup } from "@/types/api";

interface FamilyGroupsPanelProps {
  families: FamilyGroup[];
  selectedFamilyId: string;
  detail: FamilyDetailResponse | null;
  loading: boolean;
  onCreate: (name: string, description: string) => Promise<boolean>;
  onSelect: (familyId: string) => void;
}

export function FamilyGroupsPanel({
  families,
  selectedFamilyId,
  detail,
  loading,
  onCreate,
  onSelect,
}: FamilyGroupsPanelProps) {
  const [familyName, setFamilyName] = useState("");
  const [familyDesc, setFamilyDesc] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const created = await onCreate(familyName, familyDesc);
    if (created) {
      setFamilyName("");
      setFamilyDesc("");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section
        className="cs-card space-y-4 rounded-2xl p-6 lg:col-span-5"
        aria-label="Create Family Group"
      >
        <h2 className="title-2 flex items-center gap-2 text-[#FFFFFF]">
          <Plus size={20} weight="bold" className="text-[#3B82F6]" aria-hidden="true" />
          <span>Create Family Group</span>
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="family-name" className="body-4 block text-[#FFFFFF]">
              Group Name
            </label>
            <input
              id="family-name"
              type="text"
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="Example: Carter Household"
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-4 py-2"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="family-desc" className="body-4 block text-[#FFFFFF]">
              Description (Optional)
            </label>
            <input
              id="family-desc"
              type="text"
              value={familyDesc}
              onChange={(e) => setFamilyDesc(e.target.value)}
              placeholder="Parents, kids, and grandparents"
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-4 py-2"
            />
          </div>
          <button
            type="submit"
            className="button-sm cs-btn-primary min-h-[44px] w-full rounded-xl px-3 py-2"
          >
            Create Family Group
          </button>
        </form>
      </section>

      <section
        className="cs-card space-y-4 rounded-2xl p-6 lg:col-span-7"
        aria-label="Selected Family Overview"
      >
        <h2 className="title-2 flex items-center gap-2 text-[#FFFFFF]">
          <UsersThree size={20} weight="fill" className="text-[#14B8A6]" aria-hidden="true" />
          <span>Your Family Groups</span>
        </h2>
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading family groups">
            <div className="cs-skeleton h-10 w-48 rounded-xl" />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="cs-skeleton h-20 rounded-xl" />
              <div className="cs-skeleton h-20 rounded-xl" />
              <div className="cs-skeleton h-20 rounded-xl" />
            </div>
          </div>
        ) : families.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#313131] bg-[#1F1F1F] p-6">
            <p className="body-6 text-[#D4D4D8]">
              No family groups yet. Create your first group on the left to add trusted contacts and
              configure a Safe Word.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Select Family Group">
              {families.map((fam) => (
                <button
                  key={fam.id}
                  type="button"
                  aria-pressed={selectedFamilyId === fam.id}
                  onClick={() => onSelect(fam.id)}
                  className={`button-sm min-h-[42px] rounded-xl border px-3 py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                    selectedFamilyId === fam.id
                      ? "border-[#3B82F6] bg-[#272727] text-[#FFFFFF]"
                      : "border-[#313131] bg-[#1F1F1F] text-[#D4D4D8] hover:bg-[#272727]"
                  }`}
                >
                  {fam.name}
                </button>
              ))}
            </div>

            {detail && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                  <p className="caption-5 text-[#A1A1AA]">Your Role</p>
                  <p className="title-3 mt-1 capitalize text-[#FFFFFF]">
                    {detail.family.current_user_role}
                  </p>
                </div>
                <div className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                  <p className="caption-5 text-[#A1A1AA]">Safe Word Status</p>
                  <p className="title-3 mt-1 text-[#FFFFFF]">
                    {detail.family.has_active_safe_word ? "Configured" : "Not Set"}
                  </p>
                </div>
                <div className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                  <p className="caption-5 text-[#A1A1AA]">Trusted Contacts</p>
                  <p className="font-mono-data title-3 mt-1 text-[#FFFFFF]">
                    {detail.trusted_contacts.length}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
