# CALLSHIELD AI — UI/UX Audit & Proposed Redesign Structure

## 1. Audit of Existing UI

1. **Typography & Copy (`layout.tsx`, `globals.css`, pages):**
   - Currently loads `Inter` (disallowed by `landing-page-design` B1) and uses arbitrary/loose font classes (`text-3xl sm:text-5xl font-extrabold`) instead of named text styles (`heading-1`..`caption-5`) and `Geist` + `Geist Mono`.
   - Copy across pages contains hyphens inside headings/labels (e.g., `"AI-powered"`, `"Safe-Word"`, `"0-100"`, `"Non-Secret"`) and lacks `text-wrap: balance` / `text-wrap: pretty`.
2. **Colors, Borders & Surfaces (`globals.css`, `AppShell.tsx`, pages):**
   - Uses deep navy `#060d1a` / `#0b1528` and single-sided borders (`border-b`, `border-r`, `border-t`) on headers, sidebars, and sections, violating B4.
   - Spacing uses off-scale values (`p-5`, `py-3.5`, `py-2.5`, `gap-5`), and nested radii do not consistently follow `inner = outer - gap`.
3. **Icons & Motion:**
   - Currently uses `lucide-react` instead of Phosphor (`@phosphor-icons/react`).
   - Missing B7 base curve (`cubic-bezier(0.22, 1, 0.36, 1)`), `IntersectionObserver` scroll reveals, floating compact landing navbar with mobile full-height animated menu, and the mandatory B11 word-by-word Tagline Reveal section.
4. **Ship & State Completeness:**
   - Missing Privacy Policy (`/privacy`), Terms (`/terms`), custom branded `404` (`not-found.tsx`), SVG favicon (`icon.svg`), OpenGraph metadata, FAQ section on the landing page, and layout-shaped skeleton loaders for dashboard loading states.
   - Landing page hero currently places two competing button CTAs above the fold instead of one clear primary CTA.

## 2. Proposed Page & Component Structure

- **Layout Type A (Classic Hero Plus Sections):**
  1. Floating compact translucent navigation bar (with full-height mobile menu).
  2. Hero section: `#FFFFFF -> #9B9B9B` text-gradient heading (`max-w-[680px]`), plain-language subheadline, single primary CTA (`Protect My Family`), truthful deterministic-rules proof line, and interactive-style Scam Analyzer preview card.
  3. Problem to Solution section (3 clear threat patterns).
  4. Outcome-Driven Benefits section (4 concrete family & small-business benefits).
  5. Mandatory Tagline Reveal section (B11): word-by-word scroll-activated statement (`"Trust the person, not just the voice. Always verify independently before you act."`).
  6. How It Works (3 numbered steps).
  7. Future Scam Scenarios & Security Transparency (no invented metrics/testimonials).
  8. Frequently Asked Questions (6 plain-language Q&As).
  9. Risk Reversal & Final CTA + Footer (Privacy, Terms, Sign In).
- **Unified Dashboard & Auth Shell:** Carbon dark flat surfaces (`#000000`, `#181818`, `#1F1F1F`, `#272727`, `#313131`, `#131209`), full-around borders, Phosphor icons, skeleton loaders, explicit text+icon risk indicators, and consistent navigation across all 6 modules.
