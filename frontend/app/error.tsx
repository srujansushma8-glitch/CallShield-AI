"use client";

import React from "react";
import { ErrorFallback } from "@/components/ui/ErrorFallback";

export default function GlobalSegmentError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center px-4 py-12">
      <ErrorFallback onRetry={reset} homeHref="/" homeLabel="Back to home" />
    </main>
  );
}
