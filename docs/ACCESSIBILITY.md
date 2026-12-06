# Accessibility Compliance & Verification Guide

CALLSHIELD AI is designed for elderly family members, caregivers, students, and small business staff who may use keyboards, screen readers, high-contrast modes, or small mobile viewports under stress.

## Implemented Accessibility Controls (Verified in Source)

### 1. Landmarks, Skip Navigation & Semantic HTML
- **Skip Link (`frontend/app/layout.tsx`):** Provides a keyboard-accessible `<a href="#main-content">Skip to main content</a>` link as the first focusable element on every route (`sr-only` until focused with `:focus-visible`).
- **Semantic Structure:** All public and dashboard routes use semantic `<header>`, `<nav>`, `<main id="main-content">`, `<aside>`, `<section>`, `<article>`, and `<footer>` landmarks with explicit `aria-label` attributes on navigation and content regions.

### 2. Keyboard Navigation, Focus Management & Reduced Motion
- **Visible Focus Rings (`frontend/app/globals.css`):** Global `:focus-visible` rule applies a `3px solid #60a5fa` outline with `2px` offset across buttons, links, inputs, `<select>`, `<textarea>`, and `<details>`/`<summary>` controls.
- **Mobile Drawer Management (`frontend/components/LandingNav.tsx`, `frontend/components/AppShell.tsx`):**
  - Closed mobile drawers are hidden from both screen readers and Tab order (`hidden`, `aria-hidden={!open}`, `tabIndex={open ? 0 : -1}`).
  - Opening the drawer moves focus into the drawer (`firstMenuLinkRef` / `closeDrawerBtnRef`); pressing `Escape` or closing returns focus to the toggle button.
- **Reduced Motion (`frontend/app/globals.css`, `frontend/components/MotionPrimitives.tsx`):**
  - CSS `@media (prefers-reduced-motion: reduce)` disables smooth scrolling and collapses animations/transitions.
  - `RevealSection` and `TaglineReveal` detect `window.matchMedia("(prefers-reduced-motion: reduce)").matches` and render full-opacity content immediately without scroll-driven animation.

### 3. Non-Color-Only Risk & Status Indicators
- **Risk & Severity Badges (`frontend/components/RiskBadge.tsx`):** Every risk band (`low_indicators`, `moderate_indicators`, `high_indicators`, `critical_indicators`), incident severity (`low`, `medium`, `high`, `critical`), and verification outcome (`verified`, `failed`) pairs a distinct Phosphor icon (`CheckCircle`, `Info`, `Warning`, `ShieldWarning`, `XCircle`) with explicit text labels (for example, `"Critical indicators (75 to 100)"`).
- **Signal Contributions (`frontend/app/dashboard/analyzer/page.tsx`):** Detected signals display severity icons alongside numeric point badges and text severity names.
- **Drills & Verification History (`frontend/app/dashboard/drills/page.tsx`, `safe-word/page.tsx`):** Completed drills render both `CheckCircle` and `"Completed"` text; verification attempt rows render status pills with icons and text (`Matched` / `Failed`).
- **Forced Colors Mode (`frontend/app/globals.css`):** `@media (forced-colors: active)` overrides `.cs-hero-title` transparent gradient fill with `CanvasText` so Windows High Contrast users retain full legibility.

### 4. Forms, Live Regions & Screen-Reader Chart Summaries
- **Form Labels & Error Announcements:** All form controls in `login`, `register`, `analyzer`, `safe-word`, `proof-of-person`, `approvals`, `voice-lab`, `drills`, and `family` have explicit `<label htmlFor>` associations, `aria-invalid`, `aria-describedby`, and `role="alert"` / `role="status"` (`aria-live="polite"`) announcements.
- **Toggle State Attributes:** Verification mode buttons (`safe-word/page.tsx`), drill difficulty filters (`drills/page.tsx`), and family selectors (`family/page.tsx`) expose `aria-pressed`; active navigation links expose `aria-current="page"`.
- **Chart Screen-Reader Summaries (`frontend/app/dashboard/page.tsx`):** Both Recharts `BarChart` regions (`Risk category distribution` and `Scam signal frequency`) include `<ul className="sr-only">` textual breakdowns of every category/signal count, while avoiding `aria-hidden="true"` around focusable Recharts `<svg>` elements (`aria-hidden-focus` fix).

### 5. Responsive Layout & Contrast
- Verified with `0` horizontal overflow (`scrollWidth <= clientWidth`) at desktop (`1280x800`), tablet (`768x1024`), and mobile (`390x844`) viewports, including `min-w-0 overflow-hidden` on dashboard chart sections.
- High-contrast dark palette (`#FFFFFF` and `#D4D4D8` primary/secondary text, `#A1A1AA` muted/placeholder text on `#000000`/`#181818`/`#1F1F1F` surfaces) and `opacity-35` starting state on `TaglineReveal` (passes WCAG 2.0 AA `>= 3:1` large-text contrast on `#181818`).

## How to Run Accessibility & Component Checks

### 1. Frontend Component Tests (Vitest + Testing Library)
```powershell
cd frontend
npm test
```
Verifies accessible roles/alerts (`role="alert"` validation errors, `getByLabelText`, `SafetyBanner` `role="note"`, `aria-live="polite"` status announcements, and `RiskBadge` text rendering) in [components.test.tsx](../frontend/tests/components.test.tsx) and [proof_and_approvals.test.tsx](../frontend/tests/proof_and_approvals.test.tsx).

### 2. Full-Stack Playwright + `axe-core` WCAG 2.0 A/AA Tests
Ensure the frontend production bundle is built (`npm run build`), then run:
```powershell
cd frontend
# On Windows with an HTTP proxy env var set, exclude loopback addresses:
$env:NO_PROXY="localhost,127.0.0.1"
npx playwright test
```
On Linux/macOS or CI:
```bash
cd frontend
npm run build
npx playwright test
```
[e2e.spec.ts](../frontend/tests/e2e.spec.ts) executes `@axe-core/playwright` (`wcag2a`, `wcag2aa`) against `/`, `/login`, `/register`, `/dashboard`, `/dashboard/family`, `/dashboard/safe-word`, `/dashboard/proof-of-person`, `/dashboard/approvals`, `/dashboard/analyzer`, `/dashboard/drills`, and `/dashboard/voice-lab`, and asserts zero horizontal overflow at `1280x800`, `768x1024`, and `390x844`.
