import type React from "react";
import {
  CheckCircle,
  ClockCountdown,
  HourglassHigh,
  Prohibit,
  XCircle,
} from "@phosphor-icons/react";
import type { ApprovalActionType, ApprovalStatus } from "@/types/api";

export const ACTION_TYPE_LABELS: Record<ApprovalActionType, string> = {
  money_transfer: "Money transfer",
  share_otp: "Share one-time code (OTP)",
  change_bank_details: "Change bank details",
  other: "Other high-risk action",
};

interface StatusBadgeStyle {
  label: string;
  classes: string;
  Icon: React.ComponentType<{
    size?: number;
    weight?: "bold" | "fill" | "regular";
    className?: string;
  }>;
}

export const STATUS_BADGE_MAP: Record<ApprovalStatus, StatusBadgeStyle> = {
  pending: {
    label: "Pending review",
    classes: "border-[var(--border-amber)] bg-[var(--badge-mod-bg)] text-[var(--accent-amber)]",
    Icon: HourglassHigh,
  },
  approved: {
    label: "Approved",
    classes: "border-[var(--border-teal)] bg-[var(--badge-low-bg)] text-[var(--accent-teal)]",
    Icon: CheckCircle,
  },
  rejected: {
    label: "Rejected",
    classes: "border-[var(--border-rose)] bg-[var(--badge-crit-bg)] text-[var(--accent-rose)]",
    Icon: XCircle,
  },
  expired: {
    label: "Expired",
    classes:
      "border-[var(--surface-border-strong)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]",
    Icon: ClockCountdown,
  },
  cancelled: {
    label: "Cancelled",
    classes:
      "border-[var(--surface-border-strong)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]",
    Icon: Prohibit,
  },
};
