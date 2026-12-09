"use client";

import React from "react";
import { ErrorFallback } from "@/components/ui/ErrorFallback";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      title="Workspace view could not be displayed"
      description="A temporary rendering error interrupted this workspace section. Try reloading this view or return to your Intelligence Dashboard."
      onRetry={reset}
      homeHref="/dashboard"
      homeLabel="Open Intelligence Dashboard"
    />
  );
}
