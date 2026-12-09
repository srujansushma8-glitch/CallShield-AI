# CALLSHIELD AI
## Demo

- **Live app:** https://call-shield-ai.vercel.app
- **Demo video (about 2 minutes):** https://drive.google.com/file/d/1zb3nDR4Hs2k1SLluyMTk19EYqmlH5dbr/view?usp=sharing
- **API health check:** https://callshield-ai-backend.onrender.com/health

> The backend runs on a free hosting tier, so the first request after a quiet period can take about a minute while it wakes up.
## Screenshots

![Landing page in dark mode](docs/screenshots/01-landing-dark.png)
![Proof of Person: rotating code with countdown](docs/screenshots/02-proof-of-person-code.png)
![Guardian Co-Approval with cooling-off timer](docs/screenshots/04-approvals-cooling-off.png)
![Scam Analyzer risk explanation](docs/screenshots/05-scam-analyzer.png)

**Trust the person, not just the voice.**

[![CI](https://github.
com/srujansushma8-glitch/CallShield-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/srujansushma8-glitch/CallShield-AI/actions/workflows/ci.yml)

CALLSHIELD AI is a full-stack digital safety and anti-impersonation workspace built for the theme *"Imagine a future problem. Design a solution. Bring it to life."* (Area: Digital Safety & Security). It replaces voice-based trust with independent verification: per-member rotating Proof-of-Person codes, Guardian Co-Approval with mandatory cooling-off timers, deterministic scam-signal analysis, keyed family safe phrases, trusted callback directories, and interactive impersonation drills.

---

## The Future Problem (2028-2031)

By 2028-2031, real-time neural voice synthesis, low-latency call translation, and conversational AI agents make personalized voice impersonation cheap and accessible from a few seconds of public audio (voicemail greetings, social video clips, or recorded meetings). When an attacker can mimic a relative or manager in real time over phone calls or voice notes:

- Acoustic quality stops being a usable cue because listeners under emotional stress cannot reliably hear synthetic artifacts.
- Urgency and secrecy tactics push targets to transfer money, change bank details, or surrender one-time passcodes (OTPs) before checking with anyone else.
- Standard household and small-business workflows lack a shared pause mechanism between a phone call and an irreversible action.

---

## Who Is Affected

- **Elderly Family Members & Retirees:** Targeted by urgent "grandchild accident or arrest" calls demanding secrecy and immediate wire transfers or gift cards.
- **Parents & Household Caregivers:** Pressured into fast peer-to-peer transfers or credential resets during fabricated school, clinic, or travel emergencies.
- **University Students & Job Seekers:** Targeted by fake internship recruiters, landlord deposit scams, and support impersonators requesting OTPs or remote desktop access.
- **Small Business Finance & Operations Staff:** Targeted by cloned executive voice notes requesting confidential vendor wire transfers or bank-detail changes outside dual-approval workflows.

---

## Why Existing Solutions Fall Short

| Existing Solution | How It Works Today | What It Misses for 2028-2031 Impersonation |
|---|---|---|
| **Caller ID** | Displays the originating number or carrier label. | Numbers are routinely spoofed, routed through disposable VoIP accounts, or sent from compromised messaging accounts. |
| **Spam Filters** | Blocks known bulk robocall numbers and generic script signatures. | Targeted impersonation calls use real names, family relationships, and specific pretexts rather than mass-dialed robocall lists. |
| **OTP / SMS Verification** | Sends a 6-digit code over SMS to confirm a transaction or login. | Social engineers on the phone persuade victims to read the OTP aloud or approve prompts directly under manufactured panic. |
| **Deepfake Detectors** | Estimates whether an audio clip was synthetically generated. | Real-time phone audio is compressed, noisy, and short; adversarial synthesis evolves rapidly, and acoustic classifiers cannot guarantee whether a live caller is coerced or genuine. |

---

## Our Approach

CALLSHIELD AI is built around one operational rule: **verify the person through an independent channel, not the voice.**

Rather than claiming to detect deepfake audio, CALLSHIELD AI removes voice likeness and urgency from the decision loop:

1. **Proof-of-Person Rotating Codes** (`/dashboard/proof-of-person`): Each active family member has a 6-digit RFC 6238-style TOTP code (30-second window, HMAC-SHA1) derived deterministically on the server via HMAC-SHA256 from `SECRET_KEY`, `family_id`, `member_id`, and a per-member `rotation_counter`—without storing secrets in the database. On a call, the relative opens their own authenticated session, reveals their code (auto-hides after 60 seconds), and reads it aloud; the receiver enters it to confirm the person controls that live session. Rotating invalidates prior codes immediately, verification is rate-limited (5 attempts per 5 minutes per caller/target), and history never stores submitted codes or secrets.
2. **Guardian Co-Approval with Cooling-Off Timer** (`/dashboard/approvals`): Before high-risk actions (`money_transfer`, `change_bank_details`, `share_otp`, `other`), a user creates a request that another trusted family member must approve. Server-enforced rules block self-approval, reject 6-digit OTPs or 12+ digit card/account numbers in notes, expire requests after 24 hours, and enforce a mandatory cooling-off timer (default 10 minutes for transfers/bank changes, 2 minutes for others) so `can_proceed` stays `false` until both approval is granted and the timer completes.
3. **Scam Analyzer** (`/dashboard/analyzer`): Deterministic 10-signal behavioral rule engine (`0-100` heuristic risk bands) that quotes exact evidence snippets, explains each manipulation tactic, states analysis limitations, and supports an optional backend-only AI second opinion that cannot override deterministic scores.
4. **Safe-Word Protocol** (`/dashboard/safe-word`): Family safe phrases and challenge questions stored as per-record salted HMAC-SHA256 digests (`SAFE_WORD_HMAC_KEY`), with versioned rotation, persistent cooldowns, and mandatory independent callback guidance.
5. **Voice Risk Lab (Awareness & Triage Module)** (`/dashboard/voice-lab`): Accepts `.wav`, `.mp3`, `.ogg`, `.m4a`, and `.webm` uploads (up to 10 MB) with extension, MIME, and magic-byte validation, extracts container/WAV metadata, provides authenticated playback, and analyzes transcripts deterministically without claiming acoustic deepfake detection.
6. **Future Drills** (`/dashboard/drills`) & **Family Trust Network** (`/dashboard/family`): Six interactive impersonation drills across Beginner, Intermediate, and Advanced levels plus role-based family groups, trusted callback directories, and paginated incident logs.

---

## Before and After: 2030 Story

- **Without CALLSHIELD AI:** On a Friday afternoon in 2030, a college student receives a call in his mother's voice claiming she was in a minor crash, her regular phone is dead, and he must wire $1,200 immediately without telling his father. Hearing a familiar voice and panicking under the time limit, he sends an irreversible transfer.
- **With CALLSHIELD AI:** The student pauses and asks the caller to open CALLSHIELD AI and read her live **Proof-of-Person** 6-digit code; the caller stalls and insists on secrecy. He pastes the transcript into **Scam Analyzer**, which flags urgency, secrecy, callback avoidance, and payment pressure (`unverified_independent_callback_required`). Because his family also enforces **Guardian Co-Approval**, any `money_transfer` requires another family member's approval plus a 10-minute cooling-off pause. He calls his mother's saved number from **Family Trust Network**, confirms she is safe, and logs the incident.

---

## Implemented Today vs Roadmap

| Capability | Status | Details & Scope |
|---|---|---|
| **Proof-of-Person Rotating Codes** | **Implemented** | RFC 4226/6238 HMAC-SHA1 6-digit TOTP (30s step, ±1 window), HMAC-SHA256 stateless secret derivation, per-member rotation counter, `Cache-Control: no-store`, 5/5m rate limit, non-member 404 isolation, paginated no-secret audit history, reveal/auto-hide UI. Verified by backend & Vitest tests. |
| **Guardian Co-Approval & Cooling-Off** | **Implemented** | `ActionApproval` model, server-enforced self-approval block (403), requester-only cancel (403), 409 idempotency/expiry, 10m/2m configurable cooling-off, `can_proceed` calculation, 6-digit OTP and 12+ digit number rejection (422), non-member 404 IDOR protection, live countdown UI. Verified by backend & Vitest tests. |
| **Scam Analyzer** | **Implemented** | Deterministic 10-signal engine (`0-100` heuristic bands), evidence quotes, paginated scan history, optional backend-only Gemini second opinion (mocked in tests; degrades cleanly when unconfigured). |
| **Safe-Word Protocol** | **Implemented** | Per-record salted HMAC-SHA256 phrases & challenge questions, rotation, DB cooldowns, independent callback reminder. |
| **Family Trust Network & Incidents** | **Implemented** | Role-based family groups (`admin`/`member`), member invites, trusted callback contact directory, paginated incident reporting. |
| **Future Drills** | **Implemented** | 6 seeded impersonation scenarios with scoring, explanations, and progress tracking. |
| **Voice Risk Lab (Awareness Module)** | **Implemented** | Upload validation (extension, MIME, magic bytes, 10 MB limit), WAV metadata, authenticated playback, deterministic transcript analysis. Does **not** detect synthetic/deepfake audio. |
| **Security Intelligence Dashboard** | **Implemented** | SQL-aggregated KPIs, risk distribution, signal frequency, and recent activity feed. |
| **AI-Agent Shield** | **Roadmap** | Planned automated screening/gating for incoming agent-to-agent calls and assistant-initiated financial actions. Not implemented in code. |
| **Community Immunity** | **Roadmap** | Planned privacy-preserving, opt-in cross-household scam signature sharing. Not implemented in code. |
| **Live Acoustic Forensics Adapter** | **Roadmap / Simulation** | `AUDIO_FORENSICS_PROVIDER` currently returns `experimental_unavailable` when set to `none`; no live deepfake classifier is bundled or run. |
| **Outbound Invite Email / Push Alerts** | **Roadmap** | `invite_token_hash` is persisted for pending invites, and co-approval/incident notifications are visible in-app without external email/SMS/push delivery yet. |

---

## How Each Hackathon Expectation Is Met

| Expectation | Concrete Implementation | Key Files |
|---|---|---|
| **Think Ahead** | Targets the 2028-2031 threat where real-time voice cloning invalidates acoustic recognition, shifting trust to out-of-band cryptographic codes and mandatory pauses. | [docs/FUTURE_IMPACT.md](docs/FUTURE_IMPACT.md), [frontend/app/page.tsx](frontend/app/page.tsx) |
| **Identify the Impact** | Addresses elderly relatives, caregivers, students, and small business staff with explicit safety warnings against false assurance in UI and API payloads. | [frontend/components/SafetyBanner.tsx](frontend/components/SafetyBanner.tsx), [backend/app/services/scam_analyzer.py](backend/app/services/scam_analyzer.py) |
| **Imagine a Solution** | Combines Proof-of-Person rotating codes, Guardian Co-Approval cooling-off timers, deterministic scam analysis, keyed safe phrases, and rehearsal drills. | [backend/app/services/proof_of_person.py](backend/app/services/proof_of_person.py), [backend/app/services/approvals.py](backend/app/services/approvals.py), [backend/app/services/drills.py](backend/app/services/drills.py) |
| **Build a Product** | Delivers a full-stack FastAPI + SQLAlchemy/Alembic (17 tables) + Next.js 16 TypeScript application with Argon2id auth, CSRF/origin checks, rate limiting, and SQL analytics. | [backend/app/main.py](backend/app/main.py), [backend/alembic/versions/9a2f4c8e1b30_add_proof_of_person_and_action_approvals.py](backend/alembic/versions/9a2f4c8e1b30_add_proof_of_person_and_action_approvals.py), [frontend/app/dashboard/page.tsx](frontend/app/dashboard/page.tsx) |
| **Demonstrate Future Impact** | Provides live rotating codes with 60s privacy auto-hide, live co-approval cooling-off enforcement, 6 interactive drills, and accessible E2E + unit tests. | [frontend/app/dashboard/proof-of-person/page.tsx](frontend/app/dashboard/proof-of-person/page.tsx), [frontend/app/dashboard/approvals/page.tsx](frontend/app/dashboard/approvals/page.tsx), [frontend/tests/e2e.spec.ts](frontend/tests/e2e.spec.ts) |

---

## How Each Evaluation Criterion Is Addressed

| Criterion | What Is Implemented | Where to Look |
|---|---|---|
| **Code Quality** | Ruff (`E`, `F`, `I`, `W`), Black (`line-length = 100`), strict `mypy` (`disallow_untyped_defs = true`) across 60 backend source files, ESLint, Prettier, TypeScript `tsc --noEmit`, and Pydantic validators. | [backend/pyproject.toml](backend/pyproject.toml), [frontend/eslint.config.mjs](frontend/eslint.config.mjs), [frontend/.prettierrc](frontend/.prettierrc), [.github/workflows/ci.yml](.github/workflows/ci.yml) |
| **Security** | Argon2id password hashing, SHA-256 server-tracked `HttpOnly` sessions, `X-CSRF-Token` + `Origin`/`Referer` checks, stateless HMAC-SHA256 TOTP secret derivation, `hmac.compare_digest` checks, non-member `404` IDOR isolation on new proof/approval routes, OTP/card-number rejection in approval notes, Redis + sliding-window rate limits, magic-byte upload checks, JSON log redaction, and Next.js security headers. | [SECURITY.md](SECURITY.md), [docs/security.md](docs/security.md), [backend/app/security/csrf.py](backend/app/security/csrf.py), [backend/app/api/deps.py](backend/app/api/deps.py), [backend/app/api/proof_of_person.py](backend/app/api/proof_of_person.py), [backend/app/api/approvals.py](backend/app/api/approvals.py), [backend/tests/test_security_hardening.py](backend/tests/test_security_hardening.py) |
| **Efficiency** | Bounded N+1-free queries in `list_families` and `list_action_approvals` (`selectinload`), SQL-level `COUNT`/`SUM`/`GROUP BY` analytics, composite Alembic indexes on `(family_id, created_at)` and `(family_id, status, created_at)`, and paginated endpoints (`page`, `page_size` capped at 100). | [backend/app/api/families.py](backend/app/api/families.py), [backend/app/api/analytics.py](backend/app/api/analytics.py), [backend/alembic/versions/7c4e9b2a1d10_add_query_performance_indexes.py](backend/alembic/versions/7c4e9b2a1d10_add_query_performance_indexes.py), [backend/alembic/versions/9a2f4c8e1b30_add_proof_of_person_and_action_approvals.py](backend/alembic/versions/9a2f4c8e1b30_add_proof_of_person_and_action_approvals.py), [backend/tests/test_efficiency_and_pagination.py](backend/tests/test_efficiency_and_pagination.py) |
| **Testing** | 58 passing backend Pytest tests + 2 opt-in live PostgreSQL/Redis tests (**97.95% coverage**, `>= 85%` gate) including RFC 4226 HOTP vectors 0..9, TOTP window checks, Alembic roundtrip migrations, approval cooling-off/idempotency/IDOR tests; 27 Vitest + RTL component/timer/keyboard/i18n/`axe-core` tests; 7 Playwright E2E specs (runnable when `next build` can fetch Google Fonts or in CI). | [docs/testing.md](docs/testing.md), [backend/tests/test_proof_of_person.py](backend/tests/test_proof_of_person.py), [backend/tests/test_approvals.py](backend/tests/test_approvals.py), [frontend/tests/components.test.tsx](frontend/tests/components.test.tsx), [frontend/tests/proof_and_approvals.test.tsx](frontend/tests/proof_and_approvals.test.tsx), [frontend/tests/e2e.spec.ts](frontend/tests/e2e.spec.ts) |
| **Accessibility** | Skip-to-content link, `:focus-visible` 3px outline, hidden/non-tabbable closed drawers, `prefers-reduced-motion` + `forced-colors` support, icon+text badges (never color alone), `role="status"`/`aria-live="polite"` announcements, disabled-button explanations (`aria-describedby`), English/Hindi/Kannada switcher (`<html lang>` updates), and `axe-core` checks. | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md), [frontend/components/RiskBadge.tsx](frontend/components/RiskBadge.tsx), [frontend/app/dashboard/proof-of-person/page.tsx](frontend/app/dashboard/proof-of-person/page.tsx), [frontend/app/dashboard/approvals/page.tsx](frontend/app/dashboard/approvals/page.tsx), [frontend/app/globals.css](frontend/app/globals.css) |
| **Problem Statement Alignment** | Focuses on independent human/channel verification (Proof-of-Person codes, Guardian Co-Approval pauses, Safe-Word Protocol, callback directory, and drills) without making false deepfake-audio claims. | [docs/FUTURE_IMPACT.md](docs/FUTURE_IMPACT.md), [docs/final-evaluation-report.md](docs/final-evaluation-report.md), [backend/app/services/voice_lab.py](backend/app/services/voice_lab.py) |

---

## Architecture

```mermaid
flowchart LR
    User["User Browser (Desktop / Tablet / 390px Mobile)"] --> NextUI["Next.js 16 Frontend (App Router, Tailwind CSS v4, Recharts)"]
    NextUI -->|"HttpOnly Cookie + X-CSRF-Token"| FastAPI["FastAPI API Layer"]

    subgraph BackendServices["Backend Security & Domain Services"]
        Deps["deps.py + csrf.py (Session, CSRF, Origin, Family RBAC / 404 IDOR)"]
        ProofSvc["proof_of_person.py (RFC 4226/6238 TOTP + HMAC-SHA256 Derivation)"]
        ApprovalSvc["approvals.py (Cooling-Off Timer, Expiry, Note Validation)"]
        Analyzer["scam_analyzer.py (10-Signal Deterministic Engine)"]
        SafeWordSec["safe_word.py (Salted HMAC-SHA256 + Cooldowns)"]
        VoiceSvc["voice_lab.py (Magic Bytes, WAV Metadata, Local Storage)"]
        DrillSvc["drills.py (6 Future Training Scenarios)"]
        RateLim["rate_limiter.py (Redis + In-Memory Sliding Window)"]
    end

    FastAPI --> Deps
    FastAPI --> RateLim
    FastAPI --> ProofSvc
    FastAPI --> ApprovalSvc
    FastAPI --> Analyzer
    FastAPI --> SafeWordSec
    FastAPI --> VoiceSvc
    FastAPI --> DrillSvc

    FastAPI --> DB[("PostgreSQL 16 / SQLite Dev Fallback (17 Tables, Alembic)")]
    VoiceSvc --> Disk[("UPLOAD_DIR Audio Files")]
    Analyzer -->|"Optional Backend-Only"| Gemini["External AI / STT / Forensics Providers (Default: none)"]
```

### Module & Service Responsibilities

- **Backend Routers (`backend/app/api/`):** Thin FastAPI handlers (`auth.py`, `families.py`, `proof_of_person.py`, `approvals.py`, `safe_word.py`, `scans.py`, `incidents.py`, `analytics.py`, `drills.py`, `voice.py`) focused on HTTP parsing, cookie/CSRF enforcement, rate limiting via `enforce_rate_limit`, and schema serialization.
- **Backend Domain Services (`backend/app/services/`):** Encapsulate database queries, atomic transaction commits, and domain validation (`auth.py`, `incidents.py`, `scans.py`, `analytics.py`, `families.py`, `safe_word.py`, `proof_of_person.py`, `approvals.py`, `drills.py`, `scam_analyzer.py`, `ai_second_opinion.py`, `voice_lab.py`), with shared UTC helpers in `backend/app/utils/datetime_utils.py`.
- **Frontend Layering (`frontend/`):** Shared `ApiClient` helpers (`lib/api.ts`), pure validation/formatting (`lib/validation.ts`, `lib/format.ts`), modular translations (`lib/i18n/{en,hi,kn,index}.ts`), shared `PaginatedResponse<T>` (`types/api.ts`), family bootstrap hook (`hooks/useFamilySelection.ts`), reusable UI primitives (`components/ui/AlertBanner.tsx`, `FamilySelectCard.tsx`, `ErrorFallback.tsx`, `GlassTabs.tsx`), segment error boundaries (`app/error.tsx`, `app/dashboard/error.tsx`), and decomposed feature sections (`components/landing/*`, `components/proof-of-person/*`, `components/approvals/*`).

### Key Environment Variables

See [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example) for defaults:

- **Core Security & Sessions:** `SECRET_KEY`, `SAFE_WORD_HMAC_KEY`, `ENVIRONMENT`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `SESSION_TTL_HOURS`, `TRUST_PROXY_HEADERS`, `CORS_ORIGINS`.
- **Rate Limiting:** `RATE_LIMIT_AUTH_PER_MINUTE`, `RATE_LIMIT_SCAN_PER_MINUTE`, `RATE_LIMIT_VERIFY_MAX_ATTEMPTS`, `RATE_LIMIT_VERIFY_COOLDOWN_SECONDS`, `RATE_LIMIT_PROOF_VERIFY_MAX_ATTEMPTS`, `RATE_LIMIT_PROOF_VERIFY_WINDOW_SECONDS`, `RATE_LIMIT_APPROVALS_PER_MINUTE`, `RATE_LIMIT_LOGIN_MAX_ATTEMPTS`, `RATE_LIMIT_LOGIN_LOCKOUT_SECONDS`, `REDIS_URL`.
- **Proof-of-Person & Guardian Co-Approval:** `PROOF_OF_PERSON_STEP_SECONDS`, `PROOF_OF_PERSON_DIGITS`, `APPROVAL_COOLING_OFF_HIGH_RISK_SECONDS`, `APPROVAL_COOLING_OFF_DEFAULT_SECONDS`, `APPROVAL_EXPIRY_SECONDS`.
- **Uploads & Optional AI Providers:** `MAX_REQUEST_BYTES`, `MAX_AUDIO_UPLOAD_BYTES`, `UPLOAD_DIR`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_SECONDS`, `STT_PROVIDER`, `AUDIO_FORENSICS_PROVIDER`.
- **Frontend (`frontend/.env.example`):** `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_APP_NAME`.

---

## Limitations and Next Steps

1. **No Acoustic Deepfake Detection:** Voice Risk Lab validates containers, extracts WAV metadata, and runs deterministic transcript rules, but does **not** classify synthetic vs human speech. When `AUDIO_FORENSICS_PROVIDER=none`, it returns `experimental_unavailable`.
2. **Distributed Rate Limiting Requires Redis:** Multi-worker (`--workers > 1`) or multi-instance deployments should set `REDIS_URL` (a `redis` service is defined in [docker-compose.yml](docker-compose.yml)); otherwise the bounded in-process sliding-window limiter is per-worker.
3. **Optional Gemini AI Second Opinion:** `AI_PROVIDER=gemini` requires an API key in `backend/.env` ([backend/.env.example](backend/.env.example)). In tests it is verified with a mocked `AsyncClient`; it never alters deterministic scores.
4. **Localized Scope:** `hi` (Hindi) and `kn` (Kannada) translations cover authentication pages, `AppShell` navigation, the dashboard, Scam Analyzer, and primary page headings, safety banners, empty states, and main actions across `proof-of-person`, `approvals`, `family`, `safe-word`, `drills`, and `voice-lab`; landing-page marketing copy and fine-grained form subpanel labels inside subcomponents remain English.
5. **Local Audio File Storage:** Uploads are stored locally under `UPLOAD_DIR` (`./uploads`), so ephemeral container deployments should mount persistent storage or integrate object storage.
6. **Notification Delivery:** Approval decisions, Proof-of-Person events, and family invitations (`invite_token_hash`) are recorded in the database and surfaced in the web app without external email/SMS/push delivery yet.

---

## Quick Start (Fresh Clone)

### 1. Optional Databases (Docker)

`backend/.env.example` defaults `DATABASE_URL` to SQLite (`sqlite:///./callshield_dev.db`), so local setup works without Docker. To run PostgreSQL 16 and Redis instead:

```bash
docker compose up -d
```

### 2. Backend (FastAPI)

**macOS / Linux:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

**Windows PowerShell:**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (Next.js)

**macOS / Linux:**

```bash
cd frontend
npm ci
cp .env.example .env.local
npm run dev
```

**Windows PowerShell:**

```powershell
cd frontend
npm ci
copy .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Root [Makefile](Makefile) targets (`install`, `lint`, `format`, `typecheck`, `test`, `audit`, `run-backend`, `run-frontend`, `check`) are also available where GNU `make` is installed.

*Note on offline builds:* [frontend/app/layout.tsx](frontend/app/layout.tsx) uses `next/font/google` (`Geist` and `Geist_Mono`), so `npm run build` requires outbound HTTPS access to `fonts.googleapis.com`.

### 4. Optional: Gemini AI Second Opinion & Redis

In `backend/.env`:

```ini
AI_PROVIDER="gemini"
AI_API_KEY="your-google-ai-studio-key"
AI_MODEL="gemini-2.5-flash"
AI_TIMEOUT_SECONDS=12
REDIS_URL="redis://localhost:6379/0"
```

The Gemini API key is sent strictly in the `x-goog-api-key` request header, never in the URL.

---

## Deployment Preparation

- **Frontend (Vercel):** Set root directory to `frontend` and configure `NEXT_PUBLIC_API_BASE_URL` to your backend HTTPS origin.
- **Backend (Render):** Set root directory to `backend`, build command `pip install -r requirements.txt && alembic upgrade head`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Configure PostgreSQL `DATABASE_URL`, `REDIS_URL` (if multi-worker), distinct 32+ character `SECRET_KEY` and `SAFE_WORD_HMAC_KEY`, `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`, `TRUST_PROXY_HEADERS=true`, and HTTPS-only `CORS_ORIGINS`.

---

## Documentation & Policies

- [docs/FUTURE_IMPACT.md](docs/FUTURE_IMPACT.md) — 2028-2031 problem analysis, target personas, 2030 scenario, and clearly labeled target/assumption metrics.
- [docs/architecture.md](docs/architecture.md) — Monorepo layout, design principles, and 17-table schema summary.
- [docs/api-documentation.md](docs/api-documentation.md) — Endpoint reference, cookie + CSRF auth contract.
- [docs/security.md](docs/security.md) & [SECURITY.md](SECURITY.md) — Security controls, threat model, and vulnerability reporting.
- [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) — Implemented WCAG controls and `axe-core` verification steps.
- [docs/testing.md](docs/testing.md) — Backend Pytest/coverage, Vitest, lint/typecheck, and Playwright E2E commands.
- [docs/final-evaluation-report.md](docs/final-evaluation-report.md) — Evaluation audit and verification notes.
- [docs/ui-design-compliance-report.md](docs/ui-design-compliance-report.md) — Design system and accessibility checklist.
- [LICENSE](LICENSE) — MIT License (2026).
