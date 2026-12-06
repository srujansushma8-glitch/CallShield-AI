import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";

import LoginPage from "@/app/login/page";
import RegisterPage from "@/app/register/page";
import ScamAnalyzerPage from "@/app/dashboard/analyzer/page";
import SafeWordProtocolPage from "@/app/dashboard/safe-word/page";
import FamilyNetworkPage from "@/app/dashboard/family/page";
import VoiceRiskLabPage from "@/app/dashboard/voice-lab/page";
import FutureDrillsPage from "@/app/dashboard/drills/page";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import { LocaleProvider } from "@/components/LocaleProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const mockLogin = vi.fn();
const mockRegister = vi.fn();
const mockLogout = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      email: "user@example.com",
      full_name: "Test User",
      role: "user",
      is_active: true,
      created_at: new Date().toISOString(),
    },
    loading: false,
    refreshUser: vi.fn(),
    login: mockLogin,
    register: mockRegister,
    logout: mockLogout,
  }),
}));

describe("CALLSHIELD AI Frontend Component Tests", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    mockLogin.mockReset();
    mockRegister.mockReset();
  });

  it("validates login form before calling API", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter both your email/i);
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it("validates register form password length before calling API", async () => {
    const user = userEvent.setup();
    render(<RegisterPage />);
    await user.type(screen.getByLabelText(/full name/i), "Al");
    await user.type(screen.getByLabelText(/email address/i), "al@example.com");
    await user.type(screen.getByLabelText(/password/i), "short");
    await user.click(screen.getByRole("button", { name: /create account/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 10 characters/i);
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("runs Scam Analyzer workflow and renders evidence & error states", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/families")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/api/scans") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ items: [], total: 0, page: 1, page_size: 10 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/api/scans") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            id: "scan-1",
            user_id: "user-1",
            family_id: null,
            communication_type: "call_transcript",
            input_text: "Send $1000 via wire transfer right now and don't tell anyone.",
            input_hash: "abc",
            risk_score: 68,
            risk_category: "high_indicators",
            identity_verification_status: "unverified_independent_callback_required",
            detected_signals: [
              {
                signal_id: "urgent_payment_request",
                name: "Urgent payment request",
                description: "Urgent payment",
                evidence: "Send $1000 via wire transfer right now",
                severity: "high",
                raw_points: 22,
                assigned_points: 34,
                explanation: "Artificial deadline.",
              },
            ],
            ai_second_opinion: null,
            suggested_next_steps: ["Hang up and call back independently."],
            limitations: ["Heuristic risk bands are not probabilities."],
            saved: true,
            created_at: new Date().toISOString(),
          }),
          { status: 201, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ScamAnalyzerPage />);

    // Empty submission shows validation error
    await user.click(screen.getByRole("button", { name: /analyze risk signals/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 3 characters/i);

    // Load sample & submit
    await user.click(screen.getByRole("button", { name: /load sample scam transcript/i }));
    await user.click(screen.getByRole("button", { name: /analyze risk signals/i }));

    await waitFor(() => {
      expect(screen.getByText(/68/)).toBeInTheDocument();
      expect(screen.getByText(/High indicators \(50 to 74\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Urgent payment request/i)).toBeInTheDocument();
    });
  });

  it("renders Safe-Word Protocol safety banner and verification flow", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/families")) {
        return new Response(
          JSON.stringify([
            {
              id: "fam-1",
              name: "Morgan Family",
              description: null,
              created_by_id: "user-1",
              require_callback_verification: true,
              safe_word_cooldown_seconds: 300,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              current_user_role: "admin",
              has_active_safe_word: true,
              member_count: 1,
              trusted_contact_count: 1,
            },
          ]),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/safe-word")) {
        return new Response(
          JSON.stringify({
            status: {
              family_id: "fam-1",
              configured: true,
              version: 1,
              hint: "Mountain tree",
              rotated_at: new Date().toISOString(),
              safety_notice: "Not proof of identity.",
            },
            challenge_questions: [],
            recent_attempts: [],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/verify") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            verified: true,
            method: "safe_word",
            message:
              "Verification phrase matched. HOWEVER, passing a safe-word check does NOT guarantee identity.",
            identity_guarantee: "not_guaranteed_callback_required",
            independent_callback_procedure: "Call Mom on saved number.",
            remaining_attempts_before_cooldown: 5,
            cooldown_until: null,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<SafeWordProtocolPage />);

    await waitFor(() => {
      expect(screen.getByText(/Safe Phrase Is Not Proof of Identity/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/phrase spoken or sent/i), "pine cone");
    await user.click(screen.getByRole("button", { name: /check verification phrase/i }));

    await waitFor(() => {
      expect(screen.getByText(/Phrase Matched \(Still Unverified Identity\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Call Mom on saved number/i)).toBeInTheDocument();
    });
  });

  it("handles Family Network group creation and API error display", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/families") && init?.method === "POST") {
        return new Response(
          JSON.stringify({ detail: "Server rejected family creation for test" }),
          { status: 400, headers: { "content-type": "application/json" } }
        );
      }
      if (url.endsWith("/api/families")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/api/incidents")) {
        return new Response(JSON.stringify({ items: [], total: 0, page: 1, page_size: 20 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyNetworkPage />);

    await waitFor(() => {
      expect(screen.getByText(/No family groups yet/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/group name/i), "Lee Family");
    await user.click(screen.getByRole("button", { name: /create family group/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Server rejected family creation for test/i
      );
    });
  });

  it("renders non-color-only RiskBadge with icon and text label and validates Voice Risk Lab upload", async () => {
    const user = userEvent.setup();
    render(<RiskBadge category="critical_indicators" />);
    expect(screen.getByText(/Critical indicators \(75 to 100\)/i)).toBeInTheDocument();

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
      )
    );

    render(<VoiceRiskLabPage />);
    await user.click(screen.getByRole("button", { name: /Inspect Audio & Analyze/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Please select an audio file/i);
  });

  it("validates Voice Risk Lab client-side extension, empty file, and 10 MB size limits", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () =>
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<VoiceRiskLabPage />);
    const fileInput = screen.getByLabelText(/Audio File/i) as HTMLInputElement;
    const submitBtn = screen.getByRole("button", { name: /Inspect Audio & Analyze/i });

    // 1. Disallowed extension
    const exeFile = new File(["MZ"], "payload.exe", { type: "application/octet-stream" });
    await user.upload(fileInput, exeFile);
    await user.click(submitBtn);
    expect(screen.getByRole("alert")).toHaveTextContent(/Unsupported audio format/i);

    // 2. Empty valid-extension file
    const emptyWav = new File([], "empty.wav", { type: "audio/wav" });
    await user.upload(fileInput, emptyWav);
    await user.click(submitBtn);
    expect(screen.getByRole("alert")).toHaveTextContent(/Selected audio file is empty/i);

    // 3. Oversized (> 10 MB) WAV file
    const oversizedWav = new File(["RIFF"], "huge.wav", { type: "audio/wav" });
    Object.defineProperty(oversizedWav, "size", { value: 10 * 1024 * 1024 + 1 });
    await user.upload(fileInput, oversizedWav);
    await user.click(submitBtn);
    expect(screen.getByRole("alert")).toHaveTextContent(/exceeds the 10 MB upload limit/i);

    // Client-side validation must prevent any POST upload call
    expect(
      fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST"
      )
    ).toHaveLength(0);
  });

  it("renders Future Drills scenarios, validates selection, filters difficulty, and submits attempt", async () => {
    const user = userEvent.setup();
    let submittedAttempt = false;
    const scenarios = [
      {
        id: "drill-1",
        slug: "grandparent-emergency",
        title: "Emergency Relative Clone Call",
        difficulty: "beginner",
        category: "family_emergency",
        introduction: "Verify a panicked relative calling from a new phone number.",
        simulated_conversation: [
          { speaker: "Caller", line: "Grandma, I crashed my car! Wire money now!" },
        ],
        options: [
          { id: "opt_wire", label: "Send money right away." },
          { id: "opt_callback", label: "Hang up and call the saved number independently." },
        ],
        max_points: 100,
        completed: false,
        best_points: 0,
      },
      {
        id: "drill-2",
        slug: "cfo-wire",
        title: "Executive Urgent Wire",
        difficulty: "advanced",
        category: "executive_impersonation",
        introduction: "Out-of-band verification for urgent vendor invoices.",
        simulated_conversation: [{ speaker: "Executive", line: "Skip approval and wire today." }],
        options: [
          { id: "opt_pay", label: "Pay immediately." },
          { id: "opt_verify", label: "Verify via internal directory." },
        ],
        max_points: 150,
        completed: false,
        best_points: 0,
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/drills")) {
        return new Response(
          JSON.stringify(
            submittedAttempt
              ? scenarios.map((s) =>
                  s.id === "drill-1" ? { ...s, completed: true, best_points: 100 } : s
                )
              : scenarios
          ),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.endsWith("/api/drills/progress")) {
        return new Response(
          JSON.stringify({
            total_scenarios: 2,
            completed_scenarios: submittedAttempt ? 1 : 0,
            correct_scenarios: submittedAttempt ? 1 : 0,
            total_attempts: submittedAttempt ? 1 : 0,
            total_points_earned: submittedAttempt ? 100 : 0,
            max_possible_points: 250,
            completion_percent: submittedAttempt ? 50 : 0,
            by_difficulty: {
              beginner: { total: 1, completed: submittedAttempt ? 1 : 0 },
              intermediate: { total: 0, completed: 0 },
              advanced: { total: 1, completed: 0 },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/api/drills/drill-1/attempt") && init?.method === "POST") {
        submittedAttempt = true;
        return new Response(
          JSON.stringify({
            id: "att-1",
            scenario_id: "drill-1",
            selected_option_id: "opt_callback",
            is_correct: true,
            points_earned: 100,
            max_points: 100,
            feedback: "Correct safety decision! You earned 100 points.",
            correct_option_id: "opt_callback",
            correct_procedure: "Hang up and call back using a trusted saved contact.",
            explanation: "Voice clones cannot pass out-of-band callback checks.",
            created_at: new Date().toISOString(),
          }),
          { status: 201, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FutureDrillsPage />);

    await waitFor(() => {
      expect(
        screen.getAllByRole("heading", { name: /Emergency Relative Clone Call/i }).length
      ).toBeGreaterThanOrEqual(1);
    });

    // Submitting without choosing an option surfaces an accessible alert
    await user.click(screen.getByRole("button", { name: /Submit safety decision/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Please select a safety response option/i);

    // Filter difficulty to beginner -> hides advanced drill
    const beginnerFilter = screen.getByRole("button", { name: "beginner" });
    await user.click(beginnerFilter);
    expect(beginnerFilter).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByRole("heading", { name: /Executive Urgent Wire/i })
    ).not.toBeInTheDocument();

    // Select correct option & submit -> renders status feedback and updates score
    await user.click(screen.getByLabelText(/Hang up and call the saved number independently/i));
    await user.click(screen.getByRole("button", { name: /Submit safety decision/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /Correct safety decision! You earned 100 points/i
      );
      expect(screen.getByText(/100 \/ 250 pts \(50%\)/i)).toBeInTheDocument();
    });
  });

  it("paginates Scam Analyzer saved scan history across Next and Previous controls", async () => {
    const user = userEvent.setup();
    const makeScan = (idx: number) => ({
      id: `scan-${idx}`,
      user_id: "user-1",
      family_id: null,
      communication_type: "sms",
      input_text: `Suspicious message item ${idx}`,
      input_hash: `hash-${idx}`,
      risk_score: 55,
      risk_category: "high_indicators",
      identity_verification_status: "unverified_independent_callback_required",
      detected_signals: [],
      ai_second_opinion: null,
      suggested_next_steps: ["Verify independently."],
      limitations: ["Heuristic band only."],
      saved: true,
      created_at: new Date().toISOString(),
    });

    const page1Scans = Array.from({ length: 10 }, (_, i) => makeScan(i + 1));
    const page2Scans = Array.from({ length: 5 }, (_, i) => makeScan(i + 11));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/families")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/api/scans?page=2")) {
        return new Response(
          JSON.stringify({ items: page2Scans, total: 15, page: 2, page_size: 10 }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/api/scans?page=1")) {
        return new Response(
          JSON.stringify({ items: page1Scans, total: 15, page: 1, page_size: 10 }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ScamAnalyzerPage />);

    await waitFor(() => {
      expect(screen.getByText(/Showing page 1 of 2 \(15 total\)/i)).toBeInTheDocument();
    });

    const prevBtn = screen.getByRole("button", { name: /^Previous$/i });
    const nextBtn = screen.getByRole("button", { name: /^Next$/i });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    await user.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByText(/Showing page 2 of 2 \(15 total\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Suspicious message item 15/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /^Previous$/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^Next$/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /^Previous$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Showing page 1 of 2 \(15 total\)/i)).toBeInTheDocument();
    });
  });

  it("paginates Family Network incident reports across Next and Previous controls", async () => {
    const user = userEvent.setup();
    const makeIncident = (idx: number) => ({
      id: `inc-${idx}`,
      user_id: "user-1",
      family_id: null,
      scan_id: null,
      title: `Impersonation Incident ${idx}`,
      description: `Description for incident ${idx}`,
      channel: "phone_call",
      claimed_identity: null,
      severity: "high",
      status: "open",
      callback_verified: false,
      created_at: new Date().toISOString(),
    });

    const page1Inc = Array.from({ length: 10 }, (_, i) => makeIncident(i + 1));
    const page2Inc = Array.from({ length: 2 }, (_, i) => makeIncident(i + 11));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/families")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/api/incidents?page=2")) {
        return new Response(
          JSON.stringify({ items: page2Inc, total: 12, page: 2, page_size: 10 }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/api/incidents?page=1")) {
        return new Response(
          JSON.stringify({ items: page1Inc, total: 12, page: 1, page_size: 10 }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyNetworkPage />);

    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: /^Previous$/i })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /^Next$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Page 2 of 2/i)).toBeInTheDocument();
      expect(screen.getByText(/Impersonation Incident 12/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /^Next$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Previous$/i })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: /^Previous$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();
    });
  });

  it("supports keyboard Tab navigation, skip link targeting #main-content, and live status regions", async () => {
    const user = userEvent.setup();

    function KeyboardHarness() {
      const [statusMsg, setStatusMsg] = React.useState("");
      return (
        <div>
          <a href="#main-content">Skip to main content</a>
          <AppShell>
            <div className="space-y-4">
              <button type="button" onClick={() => setStatusMsg("Callback reminder queued.")}>
                Trigger status announcement
              </button>
              <div role="status" aria-live="polite">
                {statusMsg}
              </div>
            </div>
          </AppShell>
        </div>
      );
    }

    render(<KeyboardHarness />);

    // First Tab lands on skip link referencing #main-content
    await user.tab();
    const skipLink = screen.getByRole("link", { name: /Skip to main content/i });
    expect(skipLink).toHaveFocus();
    expect(skipLink).toHaveAttribute("href", "#main-content");

    const mainEl = document.getElementById("main-content");
    expect(mainEl).not.toBeNull();
    expect(mainEl?.tagName.toLowerCase()).toBe("main");

    // Next Tab enters AppShell navigation rather than hidden mobile drawer
    await user.tab();
    expect(screen.getByRole("link", { name: /CALLSHIELD AI/i })).toHaveFocus();

    // Closed mobile drawer links remain excluded from Tab order
    const mobileDrawer = screen.getByRole("dialog", { hidden: true });
    expect(mobileDrawer).toHaveAttribute("aria-hidden", "true");
    expect(mobileDrawer).toHaveAttribute("hidden");
    expect(
      screen.getByRole("button", { name: /Close navigation menu/i, hidden: true })
    ).toHaveAttribute("tabindex", "-1");

    // Keyboard activation of status trigger updates aria-live / role=status region
    const triggerBtn = screen.getByRole("button", { name: /Trigger status announcement/i });
    triggerBtn.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent(/Callback reminder queued/i);
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it("language switcher is labelled, keyboard-operable, updates html lang, and passes axe checks", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <LocaleProvider>
        <main>
          <LanguageSwitcher idPrefix="a11y" />
        </main>
      </LocaleProvider>
    );

    const select = screen.getByLabelText(/language/i);
    expect(select).toHaveValue("en");
    expect(select).toBeEnabled();
    expect(select.id).toBe("a11y-language-switcher");

    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    await user.selectOptions(select, "hi");
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("hi");
    });
    expect(screen.getByLabelText(/भाषा/i)).toHaveValue("hi");

    await user.selectOptions(screen.getByLabelText(/भाषा/i), "kn");
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("kn");
    });
    expect(screen.getByLabelText(/ಭಾಷೆ/i)).toHaveValue("kn");
  });
});
