# CALLSHIELD AI — Testing Guide

## 1. Backend Automated Tests, Coverage, Lint & Typecheck

Install development tooling once:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

Run checks:

```powershell
cd backend
.\.venv\Scripts\ruff.exe check .
.\.venv\Scripts\black.exe --check .
.\.venv\Scripts\mypy.exe app
.\.venv\Scripts\pytest.exe --cov=app --cov-fail-under=85 -v
.\.venv\Scripts\pip-audit.exe -r requirements.txt
```

Backend tests cover:
- Registration, login, logout session revocation, session expiry, and auth failures (`test_auth_and_family.py`, `test_security_hardening.py`)
- Family ownership isolation, admin/member RBAC, and private unsaved scan access control (`test_auth_and_family.py`, `test_security_hardening.py`)
- Production config validation, mandatory `X-CSRF-Token` + `Origin`/`Referer` enforcement, `X-Forwarded-For` spoofing prevention, and secret log/header redaction (`test_security_hardening.py`)
- Safe-word set, verify, rotate, challenge questions, secret non-disclosure, cooldown & 429 rate limiting (`test_safe_word_and_rate_limit.py`)
- Deterministic scam scoring reproducibility, duplicate signal deduplication, 100-point max cap, and empty/invalid inputs (`test_scam_analyzer.py`)
- Incident creation, drill scoring & progress, analytics aggregation, and voice upload extension/MIME/magic-byte validation (`test_drills_incidents_voice_analytics.py`, `test_security_hardening.py`)
- Scan/incident pagination, bounded `list_families` SQL query count (N+1 prevention), and SQL-aggregated analytics accuracy (`test_efficiency_and_pagination.py`)
- Proof-of-Person RFC 4226 HOTP vectors (counters 0..9), TOTP `±1` window validation, rotation invalidation, cross-family/wrong-member generic failure, non-member 404 isolation, 429 rate limiting, and secret-free history (`test_proof_of_person.py`)
- Guardian Co-Approval note OTP/12+ digit validation (422), 10m/2m cooling-off enforcement, `can_proceed`, self-approval 403 block, requester-only cancel, 409 idempotency/expiry, pagination bounds, and IDOR 404 isolation (`test_approvals.py`)

## 2. Frontend Component Tests, Lint, Format & Typecheck

```powershell
cd frontend
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:coverage
npm run build
npm audit --audit-level=high
```

Component tests in [components.test.tsx](../frontend/tests/components.test.tsx) and [proof_and_approvals.test.tsx](../frontend/tests/proof_and_approvals.test.tsx) cover login/register validation, Scam Analyzer workflow & error states, Safe-Word safety banner & verification, Proof-of-Person reveal/auto-hide/countdown/verify, Guardian Co-Approval validation/cooling-off/button states, Family Network error handling, `RiskBadge` rendering, and Voice Risk Lab upload validation.

## 3. End-to-End & Accessibility Tests (Playwright + axe-core)

Build the frontend production bundle first (`npm run build`), then run:

```powershell
cd frontend
# On Windows shells with an HTTP proxy env var set, exclude loopback hosts:
$env:NO_PROXY="localhost,127.0.0.1"
npx playwright test
```

[e2e.spec.ts](../frontend/tests/e2e.spec.ts) verifies the landing page, auth pages, legal/404 pages, and user journeys across dashboard modules including Proof of Person and Guardian Co-Approval, `axe-core` WCAG 2.0 A/AA checks, and responsive layouts at `1280x800`, `768x1024`, and `390x844`.
