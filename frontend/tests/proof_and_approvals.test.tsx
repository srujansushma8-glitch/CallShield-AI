import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";

import ProofOfPersonPage from "@/app/dashboard/proof-of-person/page";
import ApprovalsPage from "@/app/dashboard/approvals/page";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      email: "user@example.com",
      full_name: "Alice User",
      role: "user",
      is_active: true,
      created_at: new Date().toISOString(),
    },
    loading: false,
    refreshUser: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }),
}));

const SAMPLE_FAMILY = {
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
  member_count: 2,
  trusted_contact_count: 1,
};

const SAMPLE_MEMBERS = [
  {
    id: "mem-1",
    family_id: "fam-1",
    user_id: "user-1",
    invited_email: "user@example.com",
    display_name: "Alice User",
    role: "admin",
    status: "active",
    created_at: new Date().toISOString(),
  },
  {
    id: "mem-2",
    family_id: "fam-1",
    user_id: "user-2",
    invited_email: "bob@example.com",
    display_name: "Bob Relative",
    role: "member",
    status: "active",
    created_at: new Date().toISOString(),
  },
];

describe("Proof of Person & Guardian Co-Approval Frontend Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders Proof of Person empty state when user has no families", async () => {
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

    const { container } = render(<ProofOfPersonPage />);
    await waitFor(() => {
      expect(screen.getByText(/Create a family group first/i)).toBeInTheDocument();
    });

    const a11y = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(a11y.violations).toEqual([]);
  });

  it("supports Proof of Person reveal/auto-hide/countdown with fake timers, rotate, verify, and aria-live", async () => {
    let meCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/families")) {
        return new Response(JSON.stringify([SAMPLE_FAMILY]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/members")) {
        return new Response(JSON.stringify(SAMPLE_MEMBERS), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/proof/history")) {
        return new Response(JSON.stringify({ items: [], total: 0, page: 1, page_size: 10 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/proof/me")) {
        meCalls += 1;
        return new Response(
          JSON.stringify({
            code: meCalls === 1 ? "482910" : "931742",
            seconds_remaining: meCalls === 1 ? 10 : 30,
            step_seconds: 30,
            rotation_counter: 0,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/proof/rotate") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            rotation_counter: 1,
            message: "Your Proof-of-Person secret was rotated. Previous codes are no longer valid.",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/proof/verify") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            verified: true,
            member_display_name: "Bob Relative",
            message: "Code verified for Bob Relative.",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<ProofOfPersonPage />);

    // Wait for initial async data load
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Reveal my code/i })).toBeInTheDocument();
    });

    // Run axe before enabling fake timers
    const a11y = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(a11y.violations).toEqual([]);

    // Switch to fake timers after initial load
    vi.useFakeTimers();

    // Code is hidden initially
    expect(screen.getByText(/••• •••/)).toBeInTheDocument();

    // Reveal code
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Reveal my code/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/482 910/)).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: /Code refresh countdown/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Auto-hides in 60s/i)).toBeInTheDocument();

    // Advance 5 seconds -> countdown updates
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText(/Auto-hides in 55s/i)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /Code refresh countdown/i })).toHaveAttribute(
      "aria-valuenow",
      "5"
    );

    // Advance 5 more seconds -> triggers code refresh
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(meCalls).toBe(2);
    expect(screen.getByText(/931 742/)).toBeInTheDocument();

    // Advance remaining 50 seconds -> 60s auto-hide triggers and announces in status region
    await act(async () => {
      vi.advanceTimersByTime(50000);
    });
    expect(screen.getByText(/••• •••/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /Code hidden automatically after 60 seconds/i
    );

    vi.useRealTimers();

    // Rotate secret announces result
    const user = userEvent.setup();
    const rotateBtn = screen.getByRole("button", { name: /Rotate code/i });
    rotateBtn.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/Previous codes are no longer valid/i);
    });

    // Verify form validation blocks short code
    const codeInput = screen.getByLabelText(/6-digit code they read out/i);
    await user.type(codeInput, "123");
    await user.click(screen.getByRole("button", { name: /Verify code/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Enter the 6-digit code/i);

    // Valid 6-digit submission announces verification via role=status / aria-live=polite
    await user.clear(codeInput);
    await user.type(codeInput, "654321");
    await user.click(screen.getByRole("button", { name: /Verify code/i }));

    await waitFor(() => {
      const liveStatuses = screen.getAllByRole("status");
      expect(liveStatuses.some((el) => /Verified: Bob Relative/i.test(el.textContent || ""))).toBe(
        true
      );
    });
  });

  it("renders Approvals page, rejects OTP-like notes, and enforces button states", async () => {
    const baseNow = Date.now();

    const approvalItems = [
      {
        id: "app-own",
        family_id: "fam-1",
        requester_id: "user-1",
        requester_display_name: "Alice User",
        approver_id: null,
        approver_display_name: null,
        action_type: "money_transfer",
        amount: "250.00",
        note: "Pay plumber invoice",
        status: "pending",
        cooling_off_until: new Date(baseNow + 120_000).toISOString(),
        expires_at: new Date(baseNow + 86_400_000).toISOString(),
        decided_at: null,
        created_at: new Date(baseNow).toISOString(),
        can_proceed: false,
        cooling_off_remaining_seconds: 120,
      },
      {
        id: "app-other",
        family_id: "fam-1",
        requester_id: "user-2",
        requester_display_name: "Bob Relative",
        approver_id: "user-1",
        approver_display_name: "Alice User",
        action_type: "share_otp",
        amount: null,
        note: "Phone support check",
        status: "approved",
        cooling_off_until: new Date(baseNow + 60_000).toISOString(),
        expires_at: new Date(baseNow + 86_400_000).toISOString(),
        decided_at: new Date(baseNow).toISOString(),
        created_at: new Date(baseNow - 10_000).toISOString(),
        can_proceed: false,
        cooling_off_remaining_seconds: 60,
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/families")) {
        return new Response(JSON.stringify([SAMPLE_FAMILY]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/approvals") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            items: approvalItems,
            total: approvalItems.length,
            page: 1,
            page_size: 10,
            server_now: new Date(baseNow).toISOString(),
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/approvals") && init?.method === "POST") {
        return new Response(JSON.stringify(approvalItems[0]), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<ApprovalsPage />);

    await waitFor(() => {
      expect(screen.getByText(/Pay plumber invoice/i)).toBeInTheDocument();
    });

    const a11y = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(a11y.violations).toEqual([]);

    // Client-side validation rejects 6-digit OTP and 12+ digit card numbers
    const user = userEvent.setup();
    const noteInput = screen.getByLabelText(/Reason or context/i);
    await user.type(noteInput, "My OTP is 482910");
    await user.click(screen.getByRole("button", { name: /Submit approval request/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/6-digit OTP/i);

    await user.clear(noteInput);
    await user.type(noteInput, "Card 4111 2222 3333 4444");
    await user.click(screen.getByRole("button", { name: /Submit approval request/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/12\+ digit/i);

    // Valid note submits and announces in aria-live status region
    await user.clear(noteInput);
    await user.type(noteInput, "Contractor check");
    await user.click(screen.getByRole("button", { name: /Submit approval request/i }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/Approval request created/i);
    });

    // Own pending request disables Approve & Reject with explanation, enables Cancel
    const approveButtons = screen.getAllByRole("button", { name: /^Approve$/i });
    const cancelButtons = screen.getAllByRole("button", { name: /^Cancel$/i });
    expect(approveButtons[0]).toBeDisabled();
    expect(cancelButtons[0]).toBeEnabled();
    expect(screen.getByText(/another family member must decide your request/i)).toBeInTheDocument();

    // Approved request is currently in cooling-off
    expect(screen.getByText(/Wait for cooling-off/i)).toBeInTheDocument();
  });

  it("updates Approvals cooling-off countdown and flips to Ready to proceed under fake timers", async () => {
    vi.useFakeTimers();
    const baseNow = new Date("2026-12-06T12:00:00.000Z").getTime();
    vi.setSystemTime(baseNow);

    const approvalItem = {
      id: "app-other",
      family_id: "fam-1",
      requester_id: "user-2",
      requester_display_name: "Bob Relative",
      approver_id: "user-1",
      approver_display_name: "Alice User",
      action_type: "share_otp",
      amount: null,
      note: "Phone support check",
      status: "approved",
      cooling_off_until: new Date(baseNow + 3_000).toISOString(),
      expires_at: new Date(baseNow + 86_400_000).toISOString(),
      decided_at: new Date(baseNow).toISOString(),
      created_at: new Date(baseNow - 10_000).toISOString(),
      can_proceed: false,
      cooling_off_remaining_seconds: 3,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/families")) {
          return new Response(JSON.stringify([SAMPLE_FAMILY]), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (url.includes("/approvals")) {
          return new Response(
            JSON.stringify({
              items: [approvalItem],
              total: 1,
              page: 1,
              page_size: 10,
              server_now: new Date(baseNow).toISOString(),
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    render(<ApprovalsPage />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/Wait for cooling-off/i)).toBeInTheDocument();
    expect(screen.getByText(/00:03 remaining/i)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(4000);
    });

    expect(screen.getByText(/Ready to proceed/i)).toBeInTheDocument();
    expect(screen.getByText(/Cooling-off complete/i)).toBeInTheDocument();
  });
});
