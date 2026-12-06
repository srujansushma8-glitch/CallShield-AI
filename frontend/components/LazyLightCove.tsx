"use client";

import React from "react";
import dynamic from "next/dynamic";

const LightCoveBackground = dynamic(
  () => import("@/components/LightCoveBackground").then((mod) => mod.LightCoveBackground),
  {
    ssr: false,
    loading: () => (
      <div aria-hidden="true" className="cs-cove-fallback pointer-events-none fixed inset-0 z-0" />
    ),
  }
);

export function LazyLightCove() {
  return <LightCoveBackground />;
}
