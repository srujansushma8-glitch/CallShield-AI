"use client";

import React, { useState } from "react";
import { UserPlus } from "@phosphor-icons/react";
import type { FamilyDetailResponse } from "@/types/api";

interface FamilyMembersPanelProps {
  detail: FamilyDetailResponse;
  onInvite: (email: string, role: string) => Promise<boolean>;
}

export function FamilyMembersPanel({ detail, onInvite }: FamilyMembersPanelProps) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const invited = await onInvite(inviteEmail, inviteRole);
    if (invited) {
      setInviteEmail("");
    }
  };

  return (
    <section className="cs-card space-y-4 rounded-2xl p-6" aria-label="Family Members">
      <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
        <UserPlus
          size={20}
          weight="bold"
          className="text-[var(--accent-blue)]"
          aria-hidden="true"
        />
        <span>Family Members</span>
      </h2>

      <ul className="space-y-3">
        {detail.members.map((m) => (
          <li
            key={m.id}
            className="flex items-center justify-between rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
          >
            <div>
              <p className="body-4 text-[var(--text-primary)]">
                {m.display_name || m.invited_email}
              </p>
              <p className="caption-5 text-[var(--text-muted)]">{m.invited_email}</p>
            </div>
            <div className="text-right">
              <span className="caption-3 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-hover)] px-2 py-1 capitalize text-[var(--accent-blue)]">
                {m.role}
              </span>
              <p className="caption-5 mt-1 capitalize text-[var(--text-muted)]">{m.status}</p>
            </div>
          </li>
        ))}
      </ul>

      {detail.family.current_user_role === "admin" && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
        >
          <h3 className="title-3 text-[var(--text-primary)]">Invite Family Member</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="email"
              aria-label="Member email address"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="member@example.com"
              required
              className="cs-input body-5 min-h-[44px] rounded-xl px-3 py-2 sm:col-span-2"
            />
            <select
              aria-label="Member role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="cs-input body-5 min-h-[44px] rounded-xl px-3 py-2"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button
            type="submit"
            className="button-sm cs-glass-btn-primary min-h-[44px] w-full rounded-xl px-3 py-2"
          >
            Send Invitation
          </button>
        </form>
      )}
    </section>
  );
}
