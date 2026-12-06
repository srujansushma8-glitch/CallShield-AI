import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";

import { AppShell } from "@/components/AppShell";
import { LazyLightCove } from "@/components/LazyLightCove";
import { LocaleProvider } from "@/components/LocaleProvider";
import { THEME_STORAGE_KEY, ThemeProvider } from "@/components/ThemeProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { GlassTabs } from "@/components/ui/GlassTabs";
import { LightCoveBackground } from "@/components/LightCoveBackground";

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
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }),
}));

function mockMatchMedia(lightPreferred: boolean, reducedMotion = false) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches:
        query === "(prefers-color-scheme: light)"
          ? lightPreferred
          : query === "(prefers-reduced-motion: reduce)"
            ? reducedMotion
            : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("UI Upgrade Components", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    mockMatchMedia(false, false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("ThemeToggle & ThemeProvider", () => {
    it("defaults from prefers-color-scheme when no stored preference exists", () => {
      mockMatchMedia(true, false);
      const { rerender } = render(
        <ThemeProvider>
          <ThemeToggle />
        </ThemeProvider>
      );

      const toggle = screen.getByRole("switch", { name: "Dark mode" });
      expect(toggle).toHaveAttribute("aria-checked", "false");
      expect(document.documentElement.getAttribute("data-theme")).toBe("light");

      // Re-mount cleanly with dark system preference
      document.documentElement.removeAttribute("data-theme");
      mockMatchMedia(false, false);
      rerender(
        <ThemeProvider key="dark-default">
          <ThemeToggle />
        </ThemeProvider>
      );
      expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
        "aria-checked",
        "true"
      );
      expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    });

    it("toggles via click, Space, and Enter keys and persists in localStorage", async () => {
      const user = userEvent.setup();
      const { container } = render(
        <ThemeProvider>
          <ThemeToggle />
        </ThemeProvider>
      );

      const toggle = screen.getByRole("switch", { name: "Dark mode" });
      expect(toggle).toHaveAttribute("aria-checked", "true");

      // Click -> light
      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-checked", "false");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
      expect(document.documentElement.getAttribute("data-theme")).toBe("light");

      // Space -> dark
      toggle.focus();
      await user.keyboard(" ");
      expect(toggle).toHaveAttribute("aria-checked", "true");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

      // Enter -> light
      await user.keyboard("{Enter}");
      expect(toggle).toHaveAttribute("aria-checked", "false");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

      const a11y = await axe.run(container);
      expect(a11y.violations).toEqual([]);
    });

    it("handles localStorage errors gracefully without crashing", async () => {
      const user = userEvent.setup();
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("storage blocked");
      });
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("storage blocked");
      });

      render(
        <ThemeProvider>
          <ThemeToggle />
        </ThemeProvider>
      );

      const toggle = screen.getByRole("switch", { name: "Dark mode" });
      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-checked", "false");
      expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    });
  });

  describe("GlassTabs", () => {
    it("renders accessible tablist/tab/tabpanel roles and supports Left/Right/Home/End keyboard navigation", async () => {
      const onTabChange = vi.fn();
      const { container } = render(
        <GlassTabs
          ariaLabel="Verification views"
          idPrefix="test-tabs"
          onTabChange={onTabChange}
          tabs={[
            { id: "one", label: "Overview", panel: <p>Overview content</p> },
            { id: "two", label: "Members", panel: <p>Members content</p> },
            { id: "three", label: "Audit", panel: <p>Audit content</p> },
          ]}
        />
      );

      const tablist = screen.getByRole("tablist", { name: "Verification views" });
      expect(tablist).toBeInTheDocument();

      const tabOne = screen.getByRole("tab", { name: "Overview" });
      const tabTwo = screen.getByRole("tab", { name: "Members" });
      const tabThree = screen.getByRole("tab", { name: "Audit" });

      expect(tabOne).toHaveAttribute("aria-selected", "true");
      expect(tabOne).toHaveAttribute("tabindex", "0");
      expect(tabTwo).toHaveAttribute("aria-selected", "false");
      expect(tabTwo).toHaveAttribute("tabindex", "-1");
      expect(screen.getByRole("tabpanel")).toHaveTextContent("Overview content");

      // ArrowRight -> tabTwo
      tabOne.focus();
      fireEvent.keyDown(tabOne, { key: "ArrowRight" });
      expect(tabTwo).toHaveAttribute("aria-selected", "true");
      expect(tabTwo).toHaveAttribute("tabindex", "0");
      expect(tabOne).toHaveAttribute("tabindex", "-1");
      expect(document.activeElement).toBe(tabTwo);
      expect(onTabChange).toHaveBeenCalledWith("two");
      expect(screen.getByRole("tabpanel")).toHaveTextContent("Members content");

      // End -> tabThree
      fireEvent.keyDown(tabTwo, { key: "End" });
      expect(tabThree).toHaveAttribute("aria-selected", "true");
      expect(document.activeElement).toBe(tabThree);
      expect(screen.getByRole("tabpanel")).toHaveTextContent("Audit content");

      // ArrowRight wraps to tabOne
      fireEvent.keyDown(tabThree, { key: "ArrowRight" });
      expect(tabOne).toHaveAttribute("aria-selected", "true");
      expect(document.activeElement).toBe(tabOne);

      // ArrowLeft wraps to tabThree
      fireEvent.keyDown(tabOne, { key: "ArrowLeft" });
      expect(tabThree).toHaveAttribute("aria-selected", "true");

      // Home -> tabOne
      fireEvent.keyDown(tabThree, { key: "Home" });
      expect(tabOne).toHaveAttribute("aria-selected", "true");

      const a11y = await axe.run(container);
      expect(a11y.violations).toEqual([]);
    });
  });

  describe("LightCoveBackground", () => {
    it("does not start animation and renders aria-hidden fallback when prefers-reduced-motion is enabled", () => {
      mockMatchMedia(false, true);
      vi.stubGlobal("innerWidth", 1280);
      const rafSpy = vi.spyOn(window, "requestAnimationFrame");

      render(<LightCoveBackground />);

      const fallback = screen.getByTestId("light-cove-fallback");
      expect(fallback).toHaveAttribute("aria-hidden", "true");
      expect(fallback.className).toContain("pointer-events-none");
      expect(rafSpy).not.toHaveBeenCalled();
    });

    it("draws on canvas with capped loop, pauses when hidden/offscreen, and cleans up on unmount", () => {
      mockMatchMedia(false, false);
      vi.stubGlobal("innerWidth", 1280);
      Object.defineProperty(navigator, "hardwareConcurrency", {
        value: 8,
        configurable: true,
      });

      const mockGradient = { addColorStop: vi.fn() };
      const mockCtx = {
        setTransform: vi.fn(),
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        createRadialGradient: vi.fn(() => mockGradient),
        createLinearGradient: vi.fn(() => mockGradient),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        quadraticCurveTo: vi.fn(),
        stroke: vi.fn(),
        lineCap: "round",
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
      };
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
        mockCtx as unknown as CanvasRenderingContext2D
      );

      let nextId = 1;
      const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => nextId++);
      const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

      let intersectionCallback: ((entries: IntersectionObserverEntry[]) => void) | null = null;
      const observeSpy = vi.fn();
      const disconnectSpy = vi.fn();
      class MockIntersectionObserver {
        constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
          intersectionCallback = cb;
        }
        observe = observeSpy;
        disconnect = disconnectSpy;
        unobserve = vi.fn();
      }
      vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

      const { unmount } = render(<LightCoveBackground />);

      const wrapper = screen.getByTestId("light-cove-canvas-wrap");
      expect(wrapper).toHaveAttribute("aria-hidden", "true");
      expect(wrapper.className).toContain("pointer-events-none");
      expect(rafSpy).toHaveBeenCalledTimes(1);
      expect(observeSpy).toHaveBeenCalledTimes(1);

      // Pause when off-screen via IntersectionObserver
      act(() => {
        intersectionCallback?.([{ isIntersecting: false } as IntersectionObserverEntry]);
      });
      expect(cancelSpy).toHaveBeenCalled();

      // Resume when back on-screen
      const rafCallsBeforeResume = rafSpy.mock.calls.length;
      act(() => {
        intersectionCallback?.([{ isIntersecting: true } as IntersectionObserverEntry]);
      });
      expect(rafSpy.mock.calls.length).toBeGreaterThan(rafCallsBeforeResume);

      unmount();
      expect(cancelSpy).toHaveBeenCalled();
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
    });

    it("mounts global LazyLightCove cleanly and keeps AppShell transparent so the backdrop is visible on every route", async () => {
      mockMatchMedia(false, true);

      const { container } = render(
        <ThemeProvider>
          <LazyLightCove />
          <div className="relative z-10 min-h-screen">
            <LocaleProvider>
              <AppShell>
                <p>Workspace page</p>
              </AppShell>
            </LocaleProvider>
          </div>
        </ThemeProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId("light-cove-fallback")).toHaveAttribute("aria-hidden", "true");
      });

      const appShellRoot = container.querySelector(
        ".relative.min-h-screen.text-\\[var\\(--text-primary\\)\\]"
      );
      expect(appShellRoot).not.toBeNull();
      expect(appShellRoot?.className).not.toContain("bg-[var(--surface-canvas)]");
    });
  });
});
