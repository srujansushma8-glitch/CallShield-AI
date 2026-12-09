# CALLSHIELD AI — Architecture Overview

**Tagline:** Trust the person, not just the voice.

## 1. Monorepo Layout

- `frontend/`: Next.js 16 App Router, TypeScript, Tailwind CSS v4, Phosphor Icons (`@phosphor-icons/react`), Recharts.
- `backend/`: Python FastAPI, Pydantic v2, SQLAlchemy 2, Alembic migrations, Argon2id + HMAC-SHA256 security layer.
- `docs/`: Architecture, API, security, and testing specifications.

## 2. Core Design Principles

1. **No False Assurance:** CALLSHIELD AI never tells a user that a voice or caller is genuine merely because it sounds familiar, passes a keyword check, or passes a safe phrase.
2. **Deterministic First:** The Scam Analyzer executes deterministic rule-based heuristic detection (`backend/app/services/scam_analyzer.py`) across 10 behavioral signals. Any LLM integration (`ai_second_opinion.py`) is strictly optional, backend-only, and cannot override deterministic scores.
3. **Normalized Data Model:** 17 SQLAlchemy tables with UUID primary keys, foreign key constraints, timestamps, and strict family-level isolation.

## 3. Backend Layering & Service Responsibilities

- `app/api/deps.py`: Session authentication (`require_current_user`), family membership & admin RBAC resolution (`require_family_membership`, `require_family_admin`, `get_active_family_ids`), and fail-closed `404` IDOR isolation for non-members.
- `app/security/`: Argon2id password hashing + session tokens (`auth.py`), Origin/Referer + HMAC CSRF validation (`csrf.py`), salted safe-word digests (`safe_word.py`), sliding-window / Redis rate limiting via `enforce_rate_limit` (`rate_limiter.py`), JSON log redaction (`logging.py`), and HTTP security headers (`headers.py`).
- `app/services/`: Business & persistence logic separated from HTTP routers (`auth.py`, `incidents.py`, `scans.py`, `analytics.py`, `families.py`, `safe_word.py`, `proof_of_person.py`, `approvals.py`, `drills.py`, `scam_analyzer.py`, `ai_second_opinion.py`, `voice_lab.py`).
- `app/utils/`: Shared helpers (`datetime_utils.py` for `ensure_utc` normalization across SQLite/PostgreSQL).
- `app/api/`: Thin FastAPI routers handling request/response schemas, rate-limit enforcement, CSRF dependencies, and delegating business logic to services.

## 4. Frontend Layering (`frontend/`)

- `app/`: Next.js App Router pages and segment boundaries (`error.tsx`, `dashboard/error.tsx`).
- `components/ui/`: Reusable accessible UI primitives (`AlertBanner.tsx`, `FamilySelectCard.tsx`, `ErrorFallback.tsx`, `GlassTabs.tsx`).
- `components/`: Feature components decomposed by domain (`landing/*`, `proof-of-person/*`, `approvals/*`, `AppShell.tsx`, `ThemeToggle.tsx`, `LightCoveBackground.tsx`, `RiskBadge.tsx`).
- `hooks/`: Shared stateful client hooks (`useFamilySelection.ts`, `useAuth.tsx`).
- `lib/`: Typed HTTP client (`api.ts` with `api.get/post/delete`, `getErrorMessage`, `buildQueryString`), shared validation & formatting (`validation.ts`, `format.ts`), and modular localization (`i18n/{en,hi,kn,index}.ts`).
- `types/`: Shared TypeScript interfaces including generic `PaginatedResponse<T>` (`api.ts`).

## 5. Database Schema Summary

- `users`, `user_sessions` (Argon2id password hashes; SHA-256 hashed server-side session tokens)
- `family_groups`, `family_members`, `trusted_contacts` (role-based access: `admin` / `member`, per-member `rotation_counter`)
- `safe_word_credentials`, `challenge_questions`, `verification_attempts` (salted HMAC-SHA256 digests, cooldowns)
- `proof_verification_events` (Proof-of-Person audit history without stored codes or secrets)
- `action_approvals` (Guardian Co-Approval requests with cooling-off timer and 24-hour expiry)
- `scans`, `detected_signals`, `incidents`
- `drill_scenarios`, `drill_attempts`
- `audit_logs`, `voice_analyses`
