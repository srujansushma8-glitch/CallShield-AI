"use client";

import React, { useState } from "react";
import { PhoneCall, Trash } from "@phosphor-icons/react";
import type { FamilyDetailResponse } from "@/types/api";

export interface TrustedContactInput {
  name: string;
  relationship_label: string;
  phone_number: string;
  verification_channel: string;
}

interface TrustedContactsPanelProps {
  detail: FamilyDetailResponse;
  onAdd: (contact: TrustedContactInput) => Promise<boolean>;
  onDelete: (contactId: string, name: string) => void;
}

export function TrustedContactsPanel({ detail, onAdd, onDelete }: TrustedContactsPanelProps) {
  const [contactName, setContactName] = useState("");
  const [contactRel, setContactRel] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactChannel, setContactChannel] = useState("Direct callback on saved number");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const added = await onAdd({
      name: contactName,
      relationship_label: contactRel,
      phone_number: contactPhone,
      verification_channel: contactChannel,
    });
    if (added) {
      setContactName("");
      setContactRel("");
      setContactPhone("");
    }
  };

  return (
    <section className="cs-card space-y-4 rounded-2xl p-6" aria-label="Trusted Callback Contacts">
      <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
        <PhoneCall
          size={20}
          weight="bold"
          className="text-[var(--accent-teal)]"
          aria-hidden="true"
        />
        <span>Trusted Callback Contacts</span>
      </h2>

      {detail.trusted_contacts.length === 0 ? (
        <p className="body-6 text-[var(--text-muted)]">No trusted callback contacts added yet.</p>
      ) : (
        <ul className="space-y-3">
          {detail.trusted_contacts.map((c) => (
            <li
              key={c.id}
              className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="body-1 text-[var(--text-primary)]">{c.name}</strong>
                    <span className="caption-3 text-[var(--accent-teal)]">
                      {c.relationship_label}
                    </span>
                  </div>
                  <p className="font-mono-data caption-2 mt-1 text-[var(--text-secondary)]">
                    {c.phone_number}
                  </p>
                  <p className="caption-5 text-[var(--text-muted)]">
                    Channel: {c.verification_channel}
                  </p>
                </div>
                {detail.family.current_user_role === "admin" && (
                  <button
                    type="button"
                    onClick={() => onDelete(c.id, c.name)}
                    aria-label={`Remove trusted contact ${c.name}`}
                    className="button-xsm cs-btn-secondary inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-3 py-2 text-[var(--accent-rose)] hover:border-[var(--border-crit)]"
                  >
                    <Trash size={14} weight="bold" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4"
      >
        <h3 className="title-3 text-[var(--text-primary)]">Add trusted callback contact</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="contact-name" className="caption-1 block text-[var(--text-secondary)]">
              Contact name
            </label>
            <input
              id="contact-name"
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Contact name"
              required
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="contact-rel" className="caption-1 block text-[var(--text-secondary)]">
              Relationship label
            </label>
            <input
              id="contact-rel"
              type="text"
              value={contactRel}
              onChange={(e) => setContactRel(e.target.value)}
              placeholder="Relationship (Mother)"
              required
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="contact-phone" className="caption-1 block text-[var(--text-secondary)]">
              Verified phone number
            </label>
            <input
              id="contact-phone"
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Saved phone number"
              required
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
            />
          </div>
          <div className="space-y-2">
            <label
              htmlFor="contact-channel"
              className="caption-1 block text-[var(--text-secondary)]"
            >
              Verification channel
            </label>
            <input
              id="contact-channel"
              type="text"
              value={contactChannel}
              onChange={(e) => setContactChannel(e.target.value)}
              placeholder="Verification channel"
              required
              className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
            />
          </div>
        </div>
        <button
          type="submit"
          className="button-sm cs-glass-btn-primary min-h-[44px] w-full rounded-xl px-3 py-2"
        >
          Add Trusted Contact
        </button>
      </form>
    </section>
  );
}
