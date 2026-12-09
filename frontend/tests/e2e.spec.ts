import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function registerNewUser(page: Page, prefix: string): Promise<string> {
  const email = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.goto("/register");
  await page.getByLabel(/Full Name/i).fill(`${prefix} Tester`);
  await page.getByLabel(/Email Address/i).fill(email);
  await page.getByLabel(/Password/i).fill("StrongPassword123!");
  await page.getByRole("button", { name: /Create Account/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  return email;
}

test.describe("CALLSHIELD AI Full-Stack E2E & Accessibility", () => {
  test("Landing page, legal pages, and 404 pass accessibility and 390px mobile + desktop checks", async ({
    page,
  }) => {
    // Desktop 1280x800 check
    await page.setViewportSize({ width: 1280, height: 800 });
    const landingResponse = await page.goto("/");
    const secHeaders = landingResponse?.headers() ?? {};
    expect(secHeaders["content-security-policy"]).toContain("default-src 'self'");
    expect(secHeaders["x-content-type-options"]).toBe("nosniff");
    expect(secHeaders["x-frame-options"]).toBe("DENY");
    expect(secHeaders["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(secHeaders["permissions-policy"]).toContain("camera=()");
    expect(secHeaders["strict-transport-security"]).toContain("max-age=31536000");
    await expect(
      page.getByRole("heading", {
        name: /Your loved ones deserve protection\s+from AI voice impersonation/i,
      })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Protect my family/i }).first()).toBeVisible();

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(desktopOverflow).toBe(false);

    const accessibilityResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(accessibilityResults.violations).toEqual([]);

    // Toggle theme via accessible ThemeToggle switch and scan BOTH dark and light themes
    const themeSwitch = page.getByRole("switch", { name: /Dark mode/i });
    const initialChecked = await themeSwitch.getAttribute("aria-checked");
    await themeSwitch.click();
    const toggledTheme = initialChecked === "true" ? "light" : "dark";
    await expect(page.locator("html")).toHaveAttribute("data-theme", toggledTheme);
    const toggledA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(toggledA11y.violations).toEqual([]);

    // Restore dark theme before continuing layout checks
    if (toggledTheme === "light") {
      await themeSwitch.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    }

    // 390px Mobile responsive viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(mobileOverflow).toBe(false);

    // 768px Tablet responsive viewport check
    await page.setViewportSize({ width: 768, height: 1024 });
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(tabletOverflow).toBe(false);

    // Back to 390px Mobile for CTA & drawer checks
    await page.setViewportSize({ width: 390, height: 844 });

    // Primary CTA visible in first screen on 390px mobile
    const primaryCta = page.getByRole("link", { name: /Protect My Family/i }).first();
    await expect(primaryCta).toBeVisible();
    const box = await primaryCta.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.y + box.height).toBeLessThanOrEqual(844);
    }

    // Mobile nav toggle opens full-height menu
    await page.getByRole("button", { name: /Open navigation menu/i }).click();
    await expect(page.getByRole("dialog", { name: /Mobile Navigation/i })).toBeVisible();
    await page.getByRole("button", { name: /Close navigation menu/i }).click();

    // Legal and 404 pages + auth pages axe checks
    await page.goto("/login");
    const loginBackdrop = page.locator(
      '[data-testid="light-cove-canvas-wrap"], [data-testid="light-cove-fallback"]'
    );
    await expect(loginBackdrop).toHaveCount(1);
    await expect(loginBackdrop).toHaveAttribute("aria-hidden", "true");
    const loginA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(loginA11y.violations).toEqual([]);

    await page.goto("/register");
    const registerA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(registerA11y.violations).toEqual([]);

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /Privacy policy/i })).toBeVisible();
    await expect(
      page.locator('[data-testid="light-cove-canvas-wrap"], [data-testid="light-cove-fallback"]')
    ).toHaveCount(1);
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /Terms of use/i })).toBeVisible();
    await expect(
      page.locator('[data-testid="light-cove-canvas-wrap"], [data-testid="light-cove-fallback"]')
    ).toHaveCount(1);
    await page.goto("/does-not-exist-404");
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();
    await expect(
      page.locator('[data-testid="light-cove-canvas-wrap"], [data-testid="light-cove-fallback"]')
    ).toHaveCount(1);
  });

  test("Complete end-to-end user journey across all core modules at desktop and 390px mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const uniqueEmail = `e2e_${Date.now()}@example.com`;
    const password = "StrongPassword123!";

    // 1. Register a new user
    await page.goto("/register");
    await page.getByLabel(/Full Name/i).fill("Jordan Carter");
    await page.getByLabel(/Email Address/i).fill(uniqueEmail);
    await page.getByLabel(/Password/i).fill(password);
    await page.getByRole("button", { name: /Create Account/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(
      page.getByRole("heading", { name: /Security Intelligence Dashboard/i })
    ).toBeVisible();

    // 2. Sign out and Log in
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel(/Email Address/i).fill(uniqueEmail);
    await page.getByLabel(/Password/i).fill(password);
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 3. Create a family & 4. Add a trusted contact
    await page.getByRole("link", { name: "Family Network", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/family/);
    await expect(
      page.locator('[data-testid="light-cove-canvas-wrap"], [data-testid="light-cove-fallback"]')
    ).toHaveCount(1);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    await page.getByLabel(/Group Name/i).fill("Carter Family");
    await page.getByRole("button", { name: /Create Family Group/i }).click();
    await expect(page.getByText(/Family group "Carter Family" created/i)).toBeVisible();

    await page.getByLabel(/Contact name/i).fill("Aunt Elena");
    await page.getByLabel(/Relationship label/i).fill("Aunt");
    await page.getByLabel(/Verified phone number/i).fill("+1-555-0199");
    await page.getByRole("button", { name: /Add Trusted Contact/i }).click();
    await expect(page.getByText(/Trusted callback contact added/i)).toBeVisible();
    await expect(page.getByText("Aunt Elena")).toBeVisible();

    // 5. Configure a safe phrase and verify it
    await page.getByRole("link", { name: /Safe Word Protocol/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/safe-word/);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    await page.getByLabel(/Private Safe Phrase/i).fill("silver pine bridge");
    await page.getByLabel(/Optional Memory Hint/i).fill("Metal tree crossing");
    await page.getByRole("button", { name: /Save Safe Phrase/i }).click();
    await expect(page.getByText(/Safe phrase saved securely/i)).toBeVisible();

    await page.getByLabel(/Phrase Spoken or Sent/i).fill("silver pine bridge");
    await page.getByRole("button", { name: /Check Verification Phrase/i }).click();
    await expect(page.getByText(/Phrase Matched \(Still Unverified Identity\)/i)).toBeVisible();

    // 6. Submit a suspicious transcript & 7. Review risk assessment
    await page.getByRole("link", { name: /Scam Analyzer/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/analyzer/);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    await page.getByRole("button", { name: /Load Sample Scam Transcript/i }).click();
    await page.getByRole("button", { name: /Analyze Risk Signals/i }).click();
    await expect(page.getByText(/Heuristic Risk Score/i)).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Risk Assessment Result" })
        .getByText(/Critical indicators \(75 to 100\)/i)
    ).toBeVisible();

    // 8. Complete a Future Drill
    await page.getByRole("link", { name: /Future Drills/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/drills/);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    await page.getByLabel(/Hang up calmly, refuse secrecy/i).check();
    await page.getByRole("button", { name: /Submit Safety Decision/i }).click();
    await expect(page.getByText(/Correct safety decision/i)).toBeVisible();

    // 9. Voice Risk Lab renders cleanly
    await page.getByRole("link", { name: /Voice Risk Lab/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/voice-lab/);
    await expect(page.getByRole("heading", { name: /Voice Risk Lab/i })).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    // 10. View the analytics dashboard with real recorded data & check 390px mobile dashboard
    await page.getByRole("link", { name: /Intelligence/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    const dashBackdrop = page.locator(
      '[data-testid="light-cove-canvas-wrap"], [data-testid="light-cove-fallback"]'
    );
    await expect(dashBackdrop).toHaveCount(1);
    await expect(dashBackdrop).toHaveAttribute("aria-hidden", "true");
    await expect(page.getByText("Scam Analyses", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Scam Analysis \(call transcript\)/i)).toBeVisible();

    const dashA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(dashA11y.violations).toEqual([]);

    // Toggle theme inside AppShell and run WCAG AA axe scan in both dark and light themes
    const dashThemeSwitch = page.getByRole("switch", { name: /Dark mode/i });
    const dashInitialChecked = await dashThemeSwitch.getAttribute("aria-checked");
    const dashToggledTheme = dashInitialChecked === "true" ? "light" : "dark";
    await dashThemeSwitch.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", dashToggledTheme);
    await expect(page.locator('aside a[href="/"]').first()).toHaveCSS(
      "background-color",
      dashToggledTheme === "light" ? "rgb(241, 245, 249)" : "rgb(31, 31, 31)"
    );
    const dashToggledA11y = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(dashToggledA11y.violations).toEqual([]);

    // Tablet 768px dashboard overflow check
    await page.setViewportSize({ width: 768, height: 1024 });
    const dashTabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(dashTabletOverflow).toBe(false);

    // Mobile 390px dashboard overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    const dashMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(dashMobileOverflow).toBe(false);
  });

  test("Safe Word Protocol: set a private safe phrase and verify it without claiming identity proof", async ({
    page,
  }) => {
    await registerNewUser(page, "safe");

    await page.getByRole("link", { name: "Family Network", exact: true }).click();
    await page.getByLabel(/Group Name/i).fill("Safe Word Family");
    await page.getByRole("button", { name: /Create Family Group/i }).click();
    await expect(page.getByText(/Family group "Safe Word Family" created/i)).toBeVisible();

    await page.getByRole("link", { name: /Safe Word Protocol/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/safe-word/);

    await page.getByLabel(/Private Safe Phrase/i).fill("amber river lantern");
    await page.getByLabel(/Optional Memory Hint/i).fill("Warm water light");
    await page.getByRole("button", { name: /Save Safe Phrase/i }).click();
    await expect(page.getByText(/Safe phrase saved securely/i)).toBeVisible();

    await page.getByLabel(/Phrase Spoken or Sent/i).fill("amber river lantern");
    await page.getByRole("button", { name: /Check Verification Phrase/i }).click();

    const verificationResult = page.getByRole("status").filter({ hasText: /Phrase Matched/i });
    await expect(verificationResult).toContainText(/Phrase Matched \(Still Unverified Identity\)/i);
    await expect(verificationResult).toContainText(/Independent Callback Procedure/i);
  });

  test("Future Drills: start a scenario, submit a safety decision, and receive a scored result", async ({
    page,
  }) => {
    await registerNewUser(page, "drill");

    await page.getByRole("link", { name: /Future Drills/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/drills/);

    await page
      .getByRole("button", { name: /AI-Cloned Family Emergency Call/i })
      .first()
      .click();
    await expect(
      page
        .getByRole("region", { name: /Drill Scenario Simulation/i })
        .getByRole("heading", { level: 2, name: /AI-Cloned Family Emergency Call/i })
    ).toBeVisible();

    await page.getByLabel(/Hang up calmly, refuse secrecy/i).check();
    await page.getByRole("button", { name: /Submit Safety Decision/i }).click();

    const drillResult = page.getByRole("status").filter({ hasText: /safety|Unsafe|points/i });
    await expect(drillResult).toBeVisible();
    await expect(drillResult).toContainText(/Correct safety decision|Unsafe choice/i);
  });

  test("Voice Risk Lab: submitting without an audio file shows an accessible validation error", async ({
    page,
  }) => {
    await registerNewUser(page, "voicelab");

    await page.getByRole("link", { name: /Voice Risk Lab/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/voice-lab/);

    await page.getByRole("button", { name: /Inspect Audio & Analyze/i }).click();
    await expect(
      page.getByRole("region", { name: "Upload Audio Recording" }).getByRole("alert")
    ).toContainText(/Please select an audio file/i);
  });

  test("Family Network: invite a member and log an incident report", async ({ page }) => {
    await registerNewUser(page, "family");

    await page.getByRole("link", { name: "Family Network", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/family/);

    await page.getByLabel(/Group Name/i).fill("Invite Incident Family");
    await page.getByRole("button", { name: /Create Family Group/i }).click();
    await expect(page.getByText(/Family group "Invite Incident Family" created/i)).toBeVisible();

    await page.getByLabel(/Member email address/i).fill(`invitee_${Date.now()}@example.com`);
    await page.getByRole("button", { name: /Send Invitation/i }).click();
    await expect(page.getByText(/Member invitation recorded/i)).toBeVisible();

    await page.getByLabel(/Incident title/i).fill("Spoofed bank callback");
    await page
      .getByLabel(/Incident description/i)
      .fill("Caller claimed to be from the bank and asked for a one-time passcode.");
    await page.getByRole("button", { name: /Log Incident Report/i }).click();

    await expect(page.getByText(/Incident logged to your Family Trust Network/i)).toBeVisible();
    await expect(page.getByText(/Spoofed bank callback/i)).toBeVisible();
  });

  test("Proof of Person & Guardian Co-Approval pages pass accessibility and core interactions", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerNewUser(page, "future");

    await page.getByRole("link", { name: "Family Network", exact: true }).click();
    await page.getByLabel(/Group Name/i).fill("Future Ready Family");
    await page.getByRole("button", { name: /Create Family Group/i }).click();
    await expect(page.getByText(/Family group "Future Ready Family" created/i)).toBeVisible();

    // Proof of Person page
    await page.getByRole("link", { name: /Proof of Person/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/proof-of-person/);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    await page.getByRole("button", { name: /Reveal my code/i }).click();
    await expect(page.getByRole("progressbar", { name: /Code refresh countdown/i })).toBeVisible();
    await expect(page.getByText(/Auto-hides in/i)).toBeVisible();
    await page.getByRole("button", { name: /Hide code/i }).click();
    await expect(page.getByText(/••• •••/)).toBeVisible();

    // Guardian Co-Approval page
    await page.getByRole("link", { name: /Approvals/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/approvals/);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
    ).toEqual([]);

    await page.getByLabel(/Reason or context/i).fill("My code is 482910");
    await page.getByRole("button", { name: /Submit approval request/i }).click();
    await expect(
      page.getByRole("region", { name: /Request Guardian Co-Approval/i }).getByRole("alert")
    ).toContainText(/6-digit OTP/i);

    await page.getByLabel(/Reason or context/i).fill("Plumber invoice callback check");
    await page.getByLabel(/Amount \(optional\)/i).fill("150.00");
    await page.getByRole("button", { name: /Submit approval request/i }).click();

    await expect(page.getByText(/Plumber invoice callback check/i)).toBeVisible();
    await expect(page.getByText(/Pending review/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Approve$/i }).first()).toBeDisabled();

    await page
      .getByRole("button", { name: /^Cancel$/i })
      .first()
      .click();
    await expect(page.getByText(/Cancelled/i).first()).toBeVisible();
  });
});
