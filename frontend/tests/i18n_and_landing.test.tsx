import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import LandingPage from "@/app/page";
import FutureDrillsPage from "@/app/dashboard/drills/page";
import { LocaleProvider } from "@/components/LocaleProvider";
import { ErrorFallback } from "@/components/ui/ErrorFallback";
import { isLocale, messages, t } from "@/lib/i18n";

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    delete: vi.fn(),
  },
  apiRequest: (...args: unknown[]) => mockGet(...args),
  getErrorMessage: (_err: unknown, fallback: string) => fallback,
  buildQueryString: () => "",
  getApiBaseUrl: () => "http://localhost:8000",
  ApiError: class extends Error {
    status: number;
    detail: string;
    constructor(status: number, detail: string) {
      super(detail);
      this.status = status;
      this.detail = detail;
    }
  },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u-1", email: "user@example.com", full_name: "Test User" },
    loading: false,
    csrfToken: "csrf-token",
    refresh: vi.fn(),
    logout: vi.fn(),
    setAuthPayload: vi.fn(),
  }),
}));

vi.mock("@/components/LandingNav", () => ({
  LandingNav: () => (
    <header>
      <a href="#main-content">CALLSHIELD AI</a>
    </header>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/drills",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("i18n completeness, modular LandingPage, and ErrorFallback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockGet.mockImplementation((path: string) => {
      if (path === "/api/drills") return Promise.resolve([]);
      if (path === "/api/drills/progress") {
        return Promise.resolve({
          total_scenarios: 6,
          completed_scenarios: 0,
          total_points_earned: 0,
          max_possible_points: 600,
          completion_percent: 0,
        });
      }
      return Promise.resolve([]);
    });
  });

  it("maintains full key parity and non-empty strings across en, hi, and kn", () => {
    const enKeys = Object.keys(messages.en).sort();
    expect(Object.keys(messages.hi).sort()).toEqual(enKeys);
    expect(Object.keys(messages.kn).sort()).toEqual(enKeys);

    for (const key of enKeys as Array<keyof typeof messages.en>) {
      expect(messages.en[key].trim().length).toBeGreaterThan(0);
      expect(messages.hi[key].trim().length).toBeGreaterThan(0);
      expect(messages.kn[key].trim().length).toBeGreaterThan(0);
    }

    expect(t("detectedIndicators", "en", { count: 3 })).toBe("Detected Indicators (3)");
    expect(t("detectedIndicators", "hi", { count: 3 })).toBe("पाए गए संकेतक (3)");
    expect(t("detectedIndicators", "kn", { count: 3 })).toBe("ಪತ್ತೆಯಾದ ಸೂಚಕಗಳು (3)");
    expect(isLocale("hi")).toBe(true);
    expect(isLocale("kn")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("renders modular LandingPage sections and passes axe checks", async () => {
    const { container } = render(<LandingPage />);

    expect(
      screen.getByRole("heading", {
        name: /Your loved ones deserve protection\s+from AI voice impersonation/i,
      })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Protect my family/i }).length).toBe(2);
    expect(
      screen.getByRole("heading", { name: /Trust the person, not just the voice/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /Footer Navigation/i })).toBeInTheDocument();

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it("renders accessible ErrorFallback and invokes reset handler", async () => {
    const user = userEvent.setup();
    const reset = vi.fn();

    render(
      <ErrorFallback
        title="Custom boundary error"
        description="Something failed safely."
        onRetry={reset}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Custom boundary error");
    await user.click(screen.getByRole("button", { name: /Try again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("renders newly localized dashboard modules in Hindi when locale=hi", async () => {
    window.localStorage.setItem("callshield_locale", "hi");
    render(
      <LocaleProvider>
        <FutureDrillsPage />
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: messages.hi.drillsTitle })).toBeInTheDocument();
    });
    expect(screen.getByText(messages.hi.drillsSubtitle)).toBeInTheDocument();
  });
});
