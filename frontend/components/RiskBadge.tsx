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
    classes: "bg-[#181818] text-[#5EEAD4] border-[#14B8A6]",
    Icon: CheckCircle,
  },
  moderate_indicators: {
    label: "Moderate indicators (25 to 49)",
    classes: "bg-[#131209] text-[#FCD34D] border-[#D97706]",
    Icon: Info,
  },
  high_indicators: {
    label: "High indicators (50 to 74)",
    classes: "bg-[#131209] text-[#FDBA74] border-[#EA580C]",
    Icon: Warning,
  },
  critical_indicators: {
    label: "Critical indicators (75 to 100)",
    classes: "bg-[#1F1F1F] text-[#FDA4AF] border-[#E11D48]",
    Icon: ShieldWarning,
  },
  low: {
    label: "Low severity",
    classes: "bg-[#181818] text-[#5EEAD4] border-[#14B8A6]",
    Icon: CheckCircle,
  },
  medium: {
    label: "Medium severity",
    classes: "bg-[#131209] text-[#FCD34D] border-[#D97706]",
    Icon: Info,
  },
  high: {
    label: "High severity",
    classes: "bg-[#131209] text-[#FDBA74] border-[#EA580C]",
    Icon: Warning,
  },
  critical: {
    label: "Critical severity",
    classes: "bg-[#1F1F1F] text-[#FDA4AF] border-[#E11D48]",
    Icon: ShieldWarning,
  },
  verified: {
    label: "Phrase matched",
    classes: "bg-[#181818] text-[#5EEAD4] border-[#14B8A6]",
    Icon: CheckCircle,
  },
  failed: {
    label: "Verification failed",
    classes: "bg-[#1F1F1F] text-[#FDA4AF] border-[#E11D48]",
    Icon: XCircle,
  },
};

export function RiskBadge({ category }: { category: string }) {
  const cfg = CATEGORY_MAP[category] || {
    label: category.replace(/_/g, " "),
    classes: "bg-[#181818] text-[#D4D4D8] border-[#313131]",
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
