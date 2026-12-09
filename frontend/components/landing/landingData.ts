export interface LandingBenefit {
  title: string;
  detail: string;
}

export interface LandingFaq {
  q: string;
  a: string;
}

export interface HowItWorksStep {
  number: string;
  title: string;
  detail: string;
  accentClass: string;
}

export const BENEFITS: LandingBenefit[] = [
  {
    title: "Spot pressure tactics in seconds",
    detail:
      "Paste any call transcript, text message, email, or payment request to highlight urgency, secrecy, and credential traps.",
  },
  {
    title: "Verify through shared family protocols",
    detail:
      "Use private Safe Word phrases and challenge questions stored only as keyed cryptographic hashes on the server.",
  },
  {
    title: "Practice realistic scenarios before a crisis",
    detail:
      "Walk parents, grandparents, students, and staff through interactive drills for voice clones, fake recruiters, and director fraud.",
  },
  {
    title: "Enforce calm independent callbacks",
    detail: "Keep trusted family phone numbers one click away so nobody has to guess under panic.",
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    number: "01",
    title: "Step 1: Analyze suspicious words",
    detail:
      "Paste a call transcript, text message, or email. Our rule engine scores ten behavioral risk signals and quotes the exact evidence.",
    accentClass: "text-[var(--accent-link)]",
  },
  {
    number: "02",
    title: "Step 2: Check and call back",
    detail:
      "Test a family Safe Word or challenge question, then confirm through a callback to a previously saved number.",
    accentClass: "text-[var(--accent-teal)]",
  },
  {
    number: "03",
    title: "Step 3: Train your household",
    detail:
      "Run Future Drills across beginner, intermediate, and advanced impersonation scripts so everyone knows what to do first.",
    accentClass: "text-[var(--accent-link)]",
  },
];

export const FAQS: LandingFaq[] = [
  {
    q: "Does CALLSHIELD AI prove whether a caller's voice is real or cloned?",
    a: "No. Neither CALLSHIELD AI nor any waveform can prove a speaker is genuine from voice tone or wording alone. The platform encourages you to hang up and verify identity through a previously saved phone number.",
  },
  {
    q: "How does the Scam Analyzer calculate its risk score?",
    a: "It runs deterministic rules across ten behavioral indicators including urgent payment demands, secrecy, threats, verification avoidance, and passcode requests. Each matched indicator shows the exact words that triggered it.",
  },
  {
    q: "Is our family Safe Word stored in plain text?",
    a: "Never. Safe phrases and challenge answers are salted and hashed with a server side HMAC key before storage, and repeated wrong guesses trigger automatic cooldown delays.",
  },
  {
    q: "What happens if an AI explanation provider is unavailable?",
    a: "The deterministic rule engine works completely on its own without external AI credentials. Optional AI second opinions never invent evidence or override rule findings.",
  },
  {
    q: "Who is CALLSHIELD AI designed for?",
    a: "It is built for elderly family members, parents, students, and small business teams who need clear guidance in plain language with high contrast controls.",
  },
  {
    q: "Is there any cost or credit card required to get started?",
    a: "No credit card is required. You can create a family protection account right away and delete or rotate your family credentials at any time.",
  },
];
