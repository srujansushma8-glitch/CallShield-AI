"use client";

import React from "react";
import { PhoneCall } from "@phosphor-icons/react";

interface SafetyBannerProps {
  title?: string;
  message?: string;
}

export function SafetyBanner({
  title = "Independent callback required",
  message = "Never rely on how familiar a voice sounds, or even a matching safe phrase alone. Hang up and call the person back on a phone number you already saved.",
}: SafetyBannerProps) {
  return (
    <div
      role="note"
      aria-label={title}
      className="cs-card-caution flex items-start gap-3 rounded-2xl p-4"
    >
      <PhoneCall
        size={22}
        weight="bold"
        className="mt-0.5 shrink-0 text-[var(--accent-teal)]"
        aria-hidden="true"
      />
      <div className="space-y-1">
        <p className="title-4 text-[var(--accent-teal)]">{title}</p>
        <p className="body-6 text-[var(--text-secondary)]">{message}</p>
      </div>
    </div>
  );
}
