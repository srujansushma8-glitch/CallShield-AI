"use client";

import React from "react";
import { CheckCircle, WarningCircle } from "@phosphor-icons/react";

interface AlertBannerProps {
  variant: "error" | "success";
  message: string;
  className?: string;
}

/**
 * Accessible alert/status banner paired with semantic icon and high-contrast theme tokens.
 */
export function AlertBanner({ variant, message, className = "" }: AlertBannerProps) {
  const isError = variant === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? undefined : "polite"}
      className={`flex items-start gap-3 rounded-xl border p-4 ${
        isError
          ? "border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] text-[var(--alert-error-text)]"
          : "border-[var(--alert-success-border)] bg-[var(--alert-success-bg)] text-[var(--alert-success-text)]"
      } ${className}`}
    >
      {isError ? (
        <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
      )}
      <span className="body-6">{message}</span>
    </div>
  );
}
