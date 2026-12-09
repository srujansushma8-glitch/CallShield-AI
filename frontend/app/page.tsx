import React from "react";
import { LandingNav } from "@/components/LandingNav";
import { HeroSection } from "@/components/landing/HeroSection";
import { ProblemBenefitsSection } from "@/components/landing/ProblemBenefitsSection";
import { WorkflowCapabilitiesSection } from "@/components/landing/WorkflowCapabilitiesSection";
import { FaqSection, FinalCtaSection, LandingFooter } from "@/components/landing/FaqFooterSection";

export default function LandingPage() {
  return (
    <div className="relative min-h-screen text-[var(--text-primary)]">
      <LandingNav />

      <main id="main-content" className="relative z-10 pt-24">
        <HeroSection />
        <ProblemBenefitsSection />
        <WorkflowCapabilitiesSection />
        <FaqSection />
        <FinalCtaSection />
      </main>

      <LandingFooter />
    </div>
  );
}
