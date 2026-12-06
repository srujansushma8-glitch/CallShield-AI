# Security Policy

## Supported Versions

Security fixes are applied to the active `main` branch of this repository.

| Version / Branch | Supported |
|---|---|
| `main` (current development & hackathon release) | Yes |
| Earlier commits | No |

## Reporting a Vulnerability

Do not open a public GitHub issue for suspected security vulnerabilities, credential exposures, or authentication bypasses.

To report a vulnerability privately:
1. Use GitHub's private Security Advisories feature on this repository (`Security` -> `Advisories` -> `Report a vulnerability`), or contact the repository maintainers directly through the repository owner profile.
2. Include the affected endpoint or file path, reproduction steps, impact assessment, and any suggested mitigation.
3. We aim to acknowledge reports within 72 hours and provide a remediation status update once the issue is reproduced.

## Threat Model

CALLSHIELD AI handles family trust directories, incident logs, suspicious call/message transcripts, uploaded audio recordings, high-risk action co-approval requests, and hashed/derived family verification credentials. The primary threats modeled in the codebase are:

1. **Credential & Session Compromise:** Brute-force login attempts, weak password storage, session token theft via XSS, and stale/revoked session replay.
2. **Cross-Site Request Forgery (CSRF):** Unauthorized state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) initiated from third-party origins using browser session cookies.
3. **Cross-Tenant / Cross-Family Data Exposure (IDOR / Broken Access Control):** Users attempting to read or modify another family's safe-word status, Proof-of-Person codes/history, co-approval requests, trusted contacts, scans, incidents, or uploaded audio files.
4. **Verification Brute Force, Enumeration & Plaintext Disclosure:** Automated guessing of family safe words or 6-digit Proof-of-Person codes, probing member UUIDs across families, or leaking secrets/OTPs/card numbers in API responses, databases, notes, or logs.
5. **Self-Approval & Urgent Bypass:** A requester approving their own high-risk action or bypassing the mandatory cooling-off delay.
6. **Malicious File Uploads & Path Traversal:** Oversized uploads, disguised non-audio executables (spoofed extensions or MIME types), and directory traversal via uploaded filenames.
7. **Production Misconfiguration & Secret Leakage:** Deploying with development default secrets, `DEBUG=true`, insecure cookies, wildcard CORS, or leaking third-party AI API keys in URLs or logs.

## Implemented Controls (Verified Against Source Code)

- **Password Hashing (`backend/app/security/password.py`):** Argon2id (`argon2-cffi`, `time_cost=3`, `memory_cost=65536` KiB, `parallelism=2`, `hash_len=32`, `salt_len=16`), with automatic rehash check (`password_needs_rehash`) on login.
- **Opaque Server-Tracked Sessions (`backend/app/api/auth.py`, `backend/app/api/deps.py`, `backend/app/models/user.py`):** 32-byte URL-safe random tokens (`secrets.token_urlsafe(32)`) stored only as SHA-256 digests (`hash_token`) in `user_sessions` with `expires_at` (bounded 1–168 hours) and server-side `revoked_at` on logout. Delivered via `HttpOnly` cookies (`COOKIE_SECURE=true` enforced in production; `SameSite=none` requires `COOKIE_SECURE=true`).
- **CSRF & Origin Enforcement (`backend/app/security/csrf.py`, `backend/app/api/deps.py`):** All cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require a constant-time match (`hmac.compare_digest`) on the `X-CSRF-Token` header against `session_obj.csrf_token`, plus validation of `Origin` (or `Referer` origin when `Origin` is absent) against `CORS_ORIGINS`.
- **Family Isolation, RBAC & Non-Member 404 IDOR Protection (`backend/app/api/deps.py`, `families.py`, `safe_word.py`, `proof_of_person.py`, `approvals.py`, `scans.py`, `incidents.py`, `voice.py`):** Active `FamilyMember` membership is enforced on family-scoped endpoints (`get_family_and_membership_or_404` and `_get_approval_for_member_or_404` return `404` to non-members on Proof-of-Person and Guardian Co-Approval routes to prevent enumeration). Safe-word creation/rotation, challenge question creation, member invitations, and contact deletion require `role == "admin"`. Unsaved scans (`saved=False`) are restricted to the scan owner, and audio playback in `voice.py` is restricted to `record.user_id == current_user.id`.
- **Proof-of-Person Stateless TOTP Derivation & Abuse Controls (`backend/app/services/proof_of_person.py`, `backend/app/api/proof_of_person.py`):** Per-member secrets are derived on demand via `HMAC-SHA256(SECRET_KEY, f"{family_id}:{member_id}:{rotation_counter}")` and never stored in the database. Codes follow RFC 4226/6238 (HMAC-SHA1, 6 digits, 30s step), accept a `±1` window checked via `hmac.compare_digest` without short-circuiting, return `Cache-Control: no-store` on `/proof/me`, rate-limit verification to `5` attempts per `300` seconds per caller/target (`429` + `Retry-After`), return a generic failure message on wrong code or wrong/cross-family member, and log verification events in `proof_verification_events` without ever storing submitted codes or secrets.
- **Guardian Co-Approval Server Enforcement (`backend/app/services/approvals.py`, `backend/app/api/approvals.py`, `backend/app/schemas/approval.py`):** Blocks self-approval and self-rejection (`403`), restricts cancellation to the requester (`403`), enforces `409 Conflict` on repeat decisions or expired requests, computes `can_proceed` strictly on the server (`status == approved` and `now >= cooling_off_until` and `now < expires_at`), and rejects notes containing 6-digit OTP patterns or 12+ digit card/account numbers with HTTP `422`.
- **Keyed Safe-Word Hashing & Cooldowns (`backend/app/security/safe_word.py`, `backend/app/api/safe_word.py`):** Safe phrases and challenge answers are whitespace/case-normalized and stored as per-record 16-byte salted HMAC-SHA256 digests keyed with `SAFE_WORD_HMAC_KEY`, verified in constant time. Repeated failures trigger a database-persisted cooldown (`cooldown_until` on `VerificationAttempt`) plus per-user/family sliding-window rate limits.
- **Rate Limiting & Proxy Header Protection (`backend/app/security/rate_limiter.py`, `backend/app/api/deps.py`, `auth.py`, `scans.py`, `voice.py`, `proof_of_person.py`, `approvals.py`):** `HybridRateLimiter` uses Redis sorted-set sliding windows when `REDIS_URL` is configured and falls back automatically to the bounded in-memory `SlidingWindowRateLimiter` (`max_keys=10000` with stale bucket pruning). Protects registration, login (by both IP and normalized email), scans, voice uploads, safe-word checks, Proof-of-Person verification, and approval mutations. `X-Forwarded-For` is ignored unless `TRUST_PROXY_HEADERS=true`.
- **Audio Upload Validation & Storage (`backend/app/services/voice_lab.py`, `backend/app/api/voice.py`):** Enforces `MAX_AUDIO_UPLOAD_BYTES` (10 MB default; `MAX_REQUEST_BYTES` 11 MB for multipart overhead), extension allowlist (`.wav`, `.mp3`, `.ogg`, `.m4a`, `.webm`), MIME allowlist, and binary magic-byte inspection (`RIFF/WAVE`, `ID3`/MPEG sync, `OggS`, ISO BMFF `ftyp`, EBML WebM). Filenames are sanitized (`sanitize_audio_filename`), stored under UUID names, verified via `Path.is_relative_to()`, served with canonical extension-mapped MIME types, and unlinked on DB rollback.
- **Production Config Validation & Security Headers (`backend/app/core/config.py`, `backend/app/main.py`):** When `ENVIRONMENT=production`, startup validation rejects development/placeholder/short/low-entropy/identical `SECRET_KEY` and `SAFE_WORD_HMAC_KEY`, `DEBUG=true`, `COOKIE_SECURE=false`, wildcard `*` CORS, and non-HTTPS CORS origins, and disables `/docs`, `/redoc`, and `/openapi.json`. HTTP middleware sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, API `Content-Security-Policy`, `Cache-Control: no-store` on auth/safe-word endpoints, and HSTS in production.
- **Secret Redaction (`backend/app/core/logging.py`, `backend/app/services/ai_second_opinion.py`, `backend/app/security/audit.py`):** Structured JSON logs and `audit_logs` redact sensitive keys recursively (`password`, `safe_phrase`, `token`, `csrf_token`, `api_key`, `hmac`, `salt`, etc.) and scrub URL query secrets; Gemini API calls pass credentials in the `x-goog-api-key` header rather than query parameters.

For operational deployment notes and single-worker rate-limiter limitations, see [docs/security.md](docs/security.md).
