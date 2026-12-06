# CALLSHIELD AI — Final Hackathon Evaluation Report

**Date:** December 4, 2026  
**Scope:** End-to-end engineering, security, accessibility, efficiency, testing, and problem-alignment audit and remediation across `backend/`, `frontend/`, `docs/`, and deployment configuration (`render.yaml`).

---

## 1. Executive Summary & Deployment Readiness

CALLSHIELD AI is a functional, full-stack anti-impersonation and family verification platform built on FastAPI, SQLAlchemy 2, Alembic, Next.js 16 (App Router), TypeScript, Tailwind CSS v4, and Recharts. Over this evaluation cycle, critical security gaps (optional CSRF header bypass, missing production secret/cookie validation, `X-Forwarded-For` rate-limit spoofing, Gemini API key in URL query string, `str.startswith` upload path check, unthrottled voice uploads), database/API inefficiencies (`3*N` N+1 queries in `list_families`, full-table Python aggregation in `get_analytics_overview`, duplicate frontend mount fetches, missing composite indexes), and accessibility defects (keyboard-reachable closed mobile drawers, color-only activity/severity indicators, `aria-hidden-focus` Recharts conflict, 390px mobile chart overflow) were identified, fixed, and verified with automated tests. A final hardening pass added Redis-backed distributed rate limiting with in-memory fallback, per-email + per-IP login lockout, a dedicated `app/security/csrf.py` module, a graceful Gemini second-opinion timeout path, English/Hindi/Kannada localization with an accessible language switcher, and component splits for the analyzer, family, and safe-word pages.

### Deployment Readiness Verdict: **Ready (Single-Worker) / Redis-Enabled Multi-Worker**
- **Ready for:** Single-worker (`uvicorn ... --workers 1`) production deployment on Render + Vercel using PostgreSQL (`alembic upgrade head`), HTTPS-only `CORS_ORIGINS`, `ENVIRONMENT=production`, `COOKIE_SECURE=true`, and distinct 32+ character `SECRET_KEY` and `SAFE_WORD_HMAC_KEY`. Multi-worker (`--workers > 1`) and multi-instance deployments are supported when `REDIS_URL` points at the included Redis service; without Redis the hybrid limiter safely falls back to process-local memory.
- **Not yet fully exercised:** Live Redis, external Speech-to-Text (`STT_PROVIDER`), synthetic-media forensics (`AUDIO_FORENSICS_PROVIDER`), live Gemini calls, and live PostgreSQL execution were not exercised in this evaluation environment (Redis and Gemini paths were verified with deterministic test doubles / mocked `AsyncClient`).

---

## 2. Evaluation Across the Seven Criteria

### Criterion 1: Code Quality
- **Evidence from Implementation:**
  - Clean layered architecture: `backend/app/api/` (route handlers), `backend/app/services/` (deterministic scam scoring, AI second opinion, voice validation, drill seeding), `backend/app/security/` (Argon2id hashing, HMAC-SHA256 safe-word digests, token hashing, bounded sliding-window rate limiter, audit logging), `backend/app/models/` and `backend/app/schemas/`.
  - Frontend separation: `frontend/lib/api.ts`, `frontend/hooks/useAuth.tsx`, `frontend/types/api.ts`, reusable `AppShell`, `LandingNav`, `RiskBadge`, `SafetyBanner`, `MotionPrimitives`.
- **Issues Discovered:**
  - `backend/app/schemas/` allowed whitespace-only strings (`"    "`) to pass `min_length` checks on registration passwords, safe phrases, and challenge questions.
  - `frontend/app/dashboard/family/page.tsx` omitted UI wiring for the existing `DELETE /api/families/{family_id}/contacts/{contact_id}` endpoint and lacked incident pagination controls despite backend support.
  - `frontend/app/dashboard/voice-lab/page.tsx` lacked optional `family_id` selection and client-side size/extension validation.
- **Fixes Completed:**
  - Added non-whitespace `@field_validator` checks in `backend/app/schemas/auth.py` and `backend/app/schemas/safe_word.py`.
  - Added admin-only contact removal (`Trash` action), visible form `<label>` tags, and incident pagination in `frontend/app/dashboard/family/page.tsx`, scan history pagination in `frontend/app/dashboard/analyzer/page.tsx`, and client-side format/size validation + family selector in `frontend/app/dashboard/voice-lab/page.tsx`.
  - Extracted CSRF/origin validation into `backend/app/security/csrf.py` (used by `app/api/deps.py`) with dedicated unit tests, and split the 600+ line `family`, `safe-word`, and `analyzer` pages into focused components under `frontend/components/{family,safe-word,analyzer}/`.
  - Centralized login/register/dashboard/shell/analyzer copy in `frontend/lib/i18n.ts` with English, Hindi, and Kannada catalogs and a reusable accessible `LanguageSwitcher`.

### Criterion 2: Security
- **Issues Discovered:**
  1. **CSRF Bypass (`backend/app/api/deps.py`):** `if csrf_header is not None and not constant_time_equals(...)` skipped CSRF validation whenever a mutating cookie-authenticated request omitted `X-CSRF-Token`.
  2. **Missing Production Secret & Cookie Enforcement (`backend/app/core/config.py`):** `ENVIRONMENT=production` accepted default development secrets, placeholder `.env.example` strings, identical `SECRET_KEY` and `SAFE_WORD_HMAC_KEY`, `COOKIE_SECURE=false`, `DEBUG=true`, and wildcard `*` CORS.
  3. **API Key in URL Query String & Unredacted Exception Logging (`backend/app/services/ai_second_opinion.py`, `backend/app/core/logging.py`):** Gemini requests passed `?key={settings.ai_api_key}` in the URL, risking secret leakage in `httpx` exception strings logged under `"error"`; `redact_dict` did not recurse into lists.
  4. **IP Spoofing on Rate Limits (`backend/app/api/deps.py`, `backend/app/api/auth.py`):** `get_client_ip()` unconditionally trusted `X-Forwarded-For`, allowing trivial rate-limit bypass, and `/api/auth/login` rate-limited only by IP rather than also by normalized email.
  5. **Upload & Path Checks (`backend/app/api/voice.py`, `backend/app/services/voice_lab.py`):** `POST /api/voice/analyze` had no rate limit, did not unlink orphaned files on DB failure, used `str.startswith()` instead of `Path.is_relative_to()` for containment, did not sanitize filenames (`../../`), and served files using raw client-supplied `content_type`.
  6. **Unbounded Rate-Limiter Growth (`backend/app/security/rate_limiter.py`):** `_buckets` grew unboundedly across unique keys.
  7. **Unsaved Private Scan Exposure (`backend/app/api/scans.py`):** `get_scan` allowed family members to read scans with `saved=False`.
- **Fixes Completed:**
  - Enforced mandatory `X-CSRF-Token` constant-time validation and `Origin` / `Referer` origin checks on all cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests in `deps.py`.
  - Added `@model_validator` in `Settings` (`config.py`) rejecting dev/placeholder/short/low-entropy/identical keys, `DEBUG=true`, `COOKIE_SECURE=false`, wildcard `*`, and non-HTTPS CORS origins when `ENVIRONMENT=production` (and `SameSite=none` without `Secure` in any environment).
  - Moved Gemini key to the `x-goog-api-key` header, added `sanitize_log_text` + list recursion in `logging.py`, and scrubbed keys from exception logs.
  - Gated `X-Forwarded-For` behind `TRUST_PROXY_HEADERS` (`false` default; `true` in `render.yaml`) and added per-email login rate limiting in `auth.py`.
  - Added upload rate limiting, filename sanitization (`sanitize_audio_filename`), canonical extension-derived `media_type`, `Path.is_relative_to()`, and disk cleanup on DB rollback in `voice.py` / `voice_lab.py`.
  - Added `max_keys` pruning to `SlidingWindowRateLimiter`, restricted `get_scan` for unsaved scans to owners, disabled `/docs` & `/redoc` in production, added HSTS in production, `CSP` on `/api/*`, and `Cache-Control: no-store` on auth/safe-word routes (`main.py`).
  - Added `RedisSlidingWindowRateLimiter` + `HybridRateLimiter`: Redis sorted-set windows are used when `REDIS_URL` is set, with automatic fallback to the bounded in-memory limiter and a 30-second backoff on Redis errors. Added `redis==8.2.0` and a `redis` service to `docker-compose.yml`.
  - Added per-email + per-IP login failure throttling and temporary lockout (`RATE_LIMIT_LOGIN_MAX_ATTEMPTS`, `RATE_LIMIT_LOGIN_LOCKOUT_SECONDS`) with `Retry-After` responses and success-path counter reset in `auth.py`.

### Criterion 3: Efficiency
- **Issues Discovered:**
  1. **N+1 Queries (`backend/app/api/families.py`):** `list_families` called `_build_family_response` per row, issuing 3 extra SQL queries per family (`1 + 3*N`).
  2. **Full-Table Python Aggregation (`backend/app/api/analytics.py`):** `get_analytics_overview` fetched all `Scan`, `DetectedSignal`, `Incident`, `VerificationAttempt`, and `DrillAttempt` rows (including 15 KB `input_text` blobs) into Python memory.
  3. **Missing Composite Indexes (`backend/app/models/scan.py`, `drill.py`, `audit.py`):** Lacked composite indexes for `(user_id, saved, created_at)`, `(family_id, saved, created_at)`, `(user_id, created_at)`, `(family_id, created_at)`, `(family_id, scenario_id)`, and `(user_id, created_at)`.
  4. **Request vs. Upload Limit Mismatch (`backend/app/core/config.py`):** `max_request_bytes` equaled `max_audio_upload_bytes` (10 MB), causing valid ~10 MB multipart audio uploads with form metadata to fail middleware before reaching `voice.py`.
  5. **Duplicate Frontend Mount Requests:** `safe-word/page.tsx` re-triggered `useEffect` when `selectedQuestionId` changed on load; `family/page.tsx` fetched `loadFamilyDetail` twice after creating a family.
- **Fixes Completed:**
  - Replaced per-family queries in `list_families` with 3 grouped `IN` queries (verified via SQL statement counter test: `<= 8` total queries for 8 families).
  - Rewrote `get_analytics_overview` to use SQL `COUNT`, `SUM(CASE ...)`, `GROUP BY`, `SELECT DISTINCT`, and `LIMIT 5` for recent activity.
  - Added 6 composite indexes and backward-compatible Alembic migration `7c4e9b2a1d10_add_query_performance_indexes.py`.
  - Set `max_request_bytes = 11 * 1024 * 1024` to allow multipart overhead for 10 MB audio files.
  - Fixed React hook dependencies in `safe-word/page.tsx` and `family/page.tsx`, and added frontend pagination for scans and incidents.

### Criterion 4: Testing
- **Commands & Observed Results:**
  - **Alembic Migrations (SQLite scratch DB):** `alembic upgrade head` -> `downgrade -1` -> `upgrade head` succeeded (`3bd903b00408` -> `7c4e9b2a1d10` -> `3bd903b00408` -> `7c4e9b2a1d10`).
  - **Backend Pytest + coverage (`backend\.venv\Scripts\python.exe -m coverage run -m pytest -q`):** **44 passed in 38.5s**, **97% total coverage** (>= 85% gate, lowest module 87%), 0 failed/skipped. New/extended suites include `test_csrf_and_login_lockout.py` (CSRF extraction, Redis + hybrid limiter paths, login lockout), AI-second-opinion timeout fallback, `test_security_hardening.py`, and `test_efficiency_and_pagination.py`.
  - **Frontend Dependency Install (`npm ci`):** Installed 517 packages cleanly from `package-lock.json`.
  - **Frontend Component Tests (`npm test` / Vitest):** **12 passed in 11.3s** (1 test file, 0 failed), including the language-switcher keyboard/`html lang`/`axe-core` test.
  - **ESLint (`npm run lint`):** Exited with code 0 (0 errors, 0 warnings).
  - **TypeScript (`npx tsc --noEmit`):** Exited with code 0 (0 errors).
  - **Production Build (`npm run build`):** Built 14/14 routes cleanly with Next.js 16.5.0 Turbopack.
  - **Playwright E2E + `axe-core` WCAG 2.0 A/AA (`npx playwright test`):** **6 passed in 20.8s** covering desktop (`1280x800`), tablet (`768x1024`), and mobile (`390x844`) responsive checks (0 horizontal overflow), landing/login/register/dashboard `axe-core` scans (0 violations), legal/404 pages, full user journey, safe-word set/verify, drill scoring, Voice Lab validation, and family invite + incident logging.

#### Phase 4 API Load Test Results
Executed via `scratch/load_test.py` against a live local `uvicorn app.main:app --host 127.0.0.1 --port 8011` backed by SQLite (with 25 pre-seeded scans and `RATE_LIMIT_SCAN_PER_MINUTE=10000` to isolate throughput from rate-limit 429s):

| Endpoint | Requests | Concurrency | Errors | RPS | Min (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Mean (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /health` | 200 | 20 | 0 | 216.3 | 17.37 | 73.92 | 187.42 | 284.99 | 358.04 | 85.93 |
| `GET /api/scans?page=1&page_size=20` | 120 | 15 | 0 | 60.8 | 119.28 | 238.37 | 324.15 | 369.99 | 376.87 | 242.99 |
| `GET /api/analytics/overview` | 120 | 15 | 0 | 58.2 | 92.91 | 245.58 | 332.95 | 390.48 | 394.83 | 254.45 |
| `GET /api/drills` | 120 | 15 | 0 | 130.1 | 51.27 | 113.94 | 170.21 | 189.93 | 200.86 | 112.43 |
| `POST /api/scans` | 60 | 10 | 0 | 53.5 | 38.35 | 170.59 | 313.90 | 344.78 | 348.76 | 175.57 |

*(Note: Load test ran against single-worker SQLite on local Windows dev hardware; PostgreSQL production numbers will differ.)*

### Criterion 5: Accessibility
- **Issues Discovered:**
  1. Closed mobile drawers in `LandingNav.tsx` and `AppShell.tsx` remained in the accessibility tree and keyboard Tab order (`opacity-0 pointer-events-none` without `hidden`/`aria-hidden`/`tabIndex=-1`).
  2. `dashboard/page.tsx` rendered green `<CheckCircle>` icons and single-style pills for `critical_indicators` / `failed` activity items, and `family/page.tsx` rendered a single amber color for all incident severities.
  3. Wrapping Recharts `<ResponsiveContainer>` in `aria-hidden="true"` triggered an `axe-core` `aria-hidden-focus` violation (`role="application" tabindex="0"` on `.recharts-surface`).
  4. Recharts SVG containers caused horizontal overflow (`scrollWidth > clientWidth`) at `390px` mobile width when switching viewports.
  5. Placeholder color `#71717A` on `#000000` had borderline contrast (~4.3:1), and `family/page.tsx` inputs lacked visible `<label>` tags.
- **Fixes Completed:**
  - Added `hidden`, `aria-hidden`, `tabIndex`, and focus management on open/Escape/close in `LandingNav.tsx` and `AppShell.tsx`.
  - Updated `RiskBadge.tsx` and `dashboard/page.tsx` / `family/page.tsx` / `safe-word/page.tsx` / `analyzer/page.tsx` / `drills/page.tsx` so every risk, severity, verification, and completion indicator pairs distinct icons with explicit text labels.
  - Removed `aria-hidden="true"` from Recharts wrappers while keeping `sr-only` data summaries, and added `min-w-0 overflow-hidden` to chart sections to eliminate 390px mobile overflow.
  - Added `aria-pressed` / `aria-current` / `aria-invalid` / `aria-describedby` across interactive controls, visible `<label>` elements in `family/page.tsx`, `#A1A1AA` placeholder contrast, and `@media (forced-colors: active)` hero heading fallback in `globals.css`.
  - Added an accessible language switcher (`frontend/components/LanguageSwitcher.tsx`): labelled `<select>`, keyboard operable, unique IDs in desktop/mobile navigation, persisted locale, and `<html lang>` updates verified by a dedicated `axe-core` + interaction test.
  - Note: A `landing-page-design` skill was not installed on this workstation; UI consistency refinements followed the existing `docs/ui-ux-audit.md` design system (Geist + Geist Mono, carbon dark surfaces `#000000`/`#181818`/`#1F1F1F`, full-around borders `#313131`, `prefers-reduced-motion` compliance).

### Criterion 6: Problem Statement Alignment
- Verified across landing page (`frontend/app/page.tsx`), Scam Analyzer (`scam_analyzer.py`), Safe-Word Protocol (`safe_word.py`), Future Drills (`drills.py`), and Voice Risk Lab (`voice_lab.py`):
  - Clearly communicates **AI voice impersonation risks** (short audio clips cloned rapidly; familiar voice != identity proof).
  - Clearly communicates **social engineering & financial pressure** (10 deterministic signals: urgent payments, emergency panic, authority impersonation, secrecy, threats, OTP/credentials, gift cards/crypto/wires, verification avoidance, suspicious links, emotional manipulation).
  - Enforces **independent identity verification** (`identity_verification_status = "unverified_independent_callback_required"` even at score `0`, `SafetyBanner` across modules, `independent_callback_procedure` in `VerifyResponse`).
  - Implements **Family Safe-Word Protocol** (salted HMAC-SHA256 digests, rotation, challenge questions, cooldowns).
  - Implements **future scam awareness and training** (6 Future Drills across beginner/intermediate/advanced).
  - **No false AI voice detection claims:** Voice Risk Lab explicitly states `experimental_unavailable` and warns that neither waveforms, metadata, nor transcripts prove a caller is genuine.
  - **Advisory AI Second Opinion:** The analyzer can request an optional Gemini second opinion that explains detected signals, alternatives, and safety recommendations in a dedicated panel. It is clearly labelled advisory, never overrides the deterministic score/category, and returns a graceful fallback on timeout/error.
  - **Localized Safety Guidance:** Login, registration, navigation, dashboard, and analyzer flows are available in English, Hindi, and Kannada, with `<html lang>` kept in sync for screen readers.

### Criterion 7: Overall Implementation
- Cohesive, full-stack, zero-mock-data implementation where every module persists real records in SQLAlchemy/Alembic, authenticates via Argon2id + HTTP-only cookies + CSRF tokens, and handles optional AI/STT/forensics integrations via clean, honest fallbacks.

---

## 3. Remaining Limitations

1. **Distributed Rate Limiting Verified via Test Double:** `HybridRateLimiter` now uses Redis sorted-set sliding windows when `REDIS_URL` is configured and falls back to bounded in-memory buckets otherwise. The Redis path is covered by unit tests with a fake client, but a live Redis service was not run in this environment; production operators should still validate Redis connectivity/backoff behavior.
2. **External Providers Unconfigured in Verification:** `AI_PROVIDER=none`, `STT_PROVIDER=none`, and `AUDIO_FORENSICS_PROVIDER=none` during testing; live Gemini / Whisper / external forensics APIs were not exercised end-to-end (Gemini header handling and timeout fallback were verified with a mocked `AsyncClient`).
3. **Localization Scope:** English/Hindi/Kannada catalogs cover auth, shell, dashboard, and analyzer; family, safe-word, drills, and voice-lab body copy remains English-only.
4. **Database Dialect Tested:** Automated tests, Alembic migration checks, and load tests ran against SQLite; live PostgreSQL 16 execution was not run in this environment.
5. **Local Filesystem Audio Storage:** Uploaded audio files are written to `UPLOAD_DIR` (`./uploads`), which on ephemeral container filesystems (e.g., Render free/standard disks) will not persist across redeploys unless backed by persistent disk or object storage (S3/R2).
6. **Email Invitation Delivery & Session Management:** Family invitations activate automatically when the invited email registers/logs in rather than sending signed email invite links, and there is no "revoke all other sessions" or password-reset email flow yet.

---

## 4. Top Five Recommended Improvements

1. **Live Infrastructure Integration Tests in CI:** Run the Redis-backed limiter and Gemini second-opinion path against real services (ephemeral Redis + a recorded/mocked HTTPS server) so fallback and timeout behavior are exercised beyond unit doubles.
2. **Signed Object Storage (S3/R2) for Voice Risk Lab Audio:** Replace local `UPLOAD_DIR` disk writes with encrypted object storage and lifecycle expiration (e.g., auto-delete after 30 days) for ephemeral cloud hosts.
3. **Live PostgreSQL CI Pipeline & PgBouncer/Pool Tuning:** Run `alembic upgrade head`, `pytest`, and Playwright E2E in CI against PostgreSQL 16 (via `docker-compose.yml` service) on every pull request.
4. **Email-Verified Family Invitations & Account Recovery:** Add signed, expiring email invitations (`invite_token_hash` is already modeled on `FamilyMember`) and password-reset / "sign out all devices" session revocation endpoints.
5. **Complete Localization & Validatable STT:** Extend Hindi/Kannada coverage to family, safe-word, drills, and voice-lab copy; integrate an opt-in Whisper/Cloud STT provider with explicit consent and user-initiated scan/audio deletion endpoints for privacy compliance.
