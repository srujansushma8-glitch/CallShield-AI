"use client";

import React from "react";
import { CheckCircle, Info, ShieldWarning, Warning, XCircle } from "@phosphor-icons/react";

const CATEGORY_MAP: Record<
  string,
  {
    label: string;
    classes: string;
    Icon: React.ComponentType<{
      size?: number;
      weight?: "bold" | "fill" | "regular";
      className?: string;
    }>;
  }
> = {
  low_indicators: {
    label: "Low indicators (0 to 24)",
    classes: "bg-[var(--badge-low-bg)] text-[var(--accent-teal)] border-[var(--border-teal)]",
    Icon: CheckCircle,
  },
  moderate_indicators: {
    label: "Moderate indicators (25 to 49)",
    classes: "bg-[var(--badge-mod-bg)] text-[var(--accent-amber)] border-[var(--border-amber)]",
    Icon: Info,
  },
  high_indicators: {
    label: "High indicators (50 to 74)",
    classes: "bg-[var(--badge-high-bg)] text-[var(--accent-orange)] border-[var(--border-orange)]",
    Icon: Warning,
  },
  critical_indicators: {
    label: "Critical indicators (75 to 100)",
    classes: "bg-[var(--badge-crit-bg)] text-[var(--accent-rose)] border-[var(--border-rose)]",
    Icon: ShieldWarning,
  },
  low: {
    label: "Low severity",
    classes: "bg-[var(--badge-low-bg)] text-[var(--accent-teal)] border-[var(--border-teal)]",
    Icon: CheckCircle,
  },
  medium: {
    label: "Medium severity",
    classes: "bg-[var(--badge-mod-bg)] text-[var(--accent-amber)] border-[var(--border-amber)]",
    Icon: Info,
  },
  high: {
    label: "High severity",
    classes: "bg-[var(--badge-high-bg)] text-[var(--accent-orange)] border-[var(--border-orange)]",
    Icon: Warning,
  },
  critical: {
    label: "Critical severity",
    classes: "bg-[var(--badge-crit-bg)] text-[var(--accent-rose)] border-[var(--border-rose)]",
    Icon: ShieldWarning,
  },
  verified: {
    label: "Phrase matched",
    classes: "bg-[var(--badge-low-bg)] text-[var(--accent-teal)] border-[var(--border-teal)]",
    Icon: CheckCircle,
  },
  failed: {
    label: "Verification failed",
    classes: "bg-[var(--badge-crit-bg)] text-[var(--accent-rose)] border-[var(--border-rose)]",
    Icon: XCircle,
  },
};

export function RiskBadge({ category }: { category: string }) {
  const cfg = CATEGORY_MAP[category] || {
    label: category.replace(/_/g, " "),
    classes: "bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--surface-border)]",
    Icon: Info,
  };
  const { Icon } = cfg;

  return (
    <span
      className={`caption-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 ${cfg.classes}`}
    >
      <Icon size={16} weight="bold" className="shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
