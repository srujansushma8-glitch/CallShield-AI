# CALLSHIELD AI — API Documentation

Base URL (local): `http://localhost:8000`
Authentication: HTTP-only `callshield_session` cookie + required `X-CSRF-Token` header on all authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`).

## Health
- `GET /health` — Returns service, database connectivity, and optional provider status.

## Authentication
- `POST /api/auth/register` — Create user account (`email`, `full_name`, `password` >= 10 chars), sets session cookie.
- `POST /api/auth/login` — Authenticate with Argon2id, sets session cookie.
- `POST /api/auth/logout` — Revokes server-side session and clears cookie.
- `GET /api/auth/me` — Returns current authenticated user and CSRF token.

## Family Trust Network
- `POST /api/families` — Create a family group (creator becomes `admin`).
- `GET /api/families` — List active families for the current user.
- `GET /api/families/{family_id}` — Family details, members, and trusted callback contacts.
- `POST /api/families/{family_id}/invite` — Admin-only member invitation (`admin` or `member`).
- `GET /api/families/{family_id}/members` — List non-revoked family members.
- `POST /api/families/{family_id}/contacts` — Add trusted callback contact.
- `GET /api/families/{family_id}/contacts` — List trusted callback contacts.
- `DELETE /api/families/{family_id}/contacts/{contact_id}` — Admin-only contact removal.

## Safe-Word Protocol
- `GET /api/families/{family_id}/safe-word` — Safe-word status (never returns plaintext secret), challenge questions, and recent attempts.
- `POST /api/families/{family_id}/safe-word` — Admin-only safe phrase setup (stored as salted HMAC-SHA256).
- `POST /api/families/{family_id}/safe-word/rotate` — Admin-only rotation; deactivates prior version.
- `POST /api/families/{family_id}/challenge-questions` — Admin-only challenge question setup.
- `POST /api/families/{family_id}/verify` — Verify candidate phrase or challenge answer with sliding-window rate limits and repeated-failure cooldowns.

## Proof of Person
- `GET /api/families/{family_id}/proof/me` — Returns `{code, seconds_remaining, step_seconds, rotation_counter}` for the authenticated member (`Cache-Control: no-store`; non-member receives `404`).
- `POST /api/families/{family_id}/proof/verify` — Verify another same-family member's 6-digit TOTP code (`±1` step window, rate-limited to 5 attempts per 5 minutes per caller/target, generic failure message).
- `POST /api/families/{family_id}/proof/rotate` — Increment the authenticated member's `rotation_counter`, invalidating prior codes.
- `GET /api/families/{family_id}/proof/history` — Paginated audit history (`page`, `page_size`) without storing submitted codes or secrets.

## Guardian Co-Approval
- `POST /api/families/{family_id}/approvals` — Create a high-risk action approval request (`money_transfer`, `share_otp`, `change_bank_details`, `other`) with cooling-off timer (10 min for transfers/bank changes, 2 min otherwise) and 24h expiry. Rejects 6-digit OTPs or 12+ digit numbers in notes (`422`).
- `GET /api/families/{family_id}/approvals` — Paginated co-approval queue newest first (`can_proceed` computed server-side).
- `POST /api/approvals/{approval_id}/approve` — Approve another family member's pending request (`403` on self-approval, `409` if already decided/expired, `404` for non-members).
- `POST /api/approvals/{approval_id}/reject` — Reject another family member's pending request (`403` on self-rejection, `409` if already decided/expired).
- `POST /api/approvals/{approval_id}/cancel` — Cancel own pending request (`403` for non-requester, `409` if already decided/expired).

## Scam Analyzer & Incidents
- `POST /api/scans` — Run deterministic 10-signal scam analysis (+ optional AI second opinion).
- `GET /api/scans` — Paginated scan history for current user / authorized families.
- `GET /api/scans/{scan_id}` — Retrieve scan detail.
- `POST /api/incidents` — Report an impersonation incident.
- `GET /api/incidents` — Paginated incidents.
- `GET /api/incidents/{incident_id}` — Retrieve incident detail.

## Voice Risk Lab
- `POST /api/voice/analyze` — Multipart audio upload (`.wav/.mp3/.ogg/.m4a/.webm`, max 10 MB), magic-byte validation, metadata extraction, optional transcript analysis.
- `GET /api/voice/{analysis_id}/audio` — Authenticated audio playback stream.

## Future Drills & Analytics
- `GET /api/drills` — List interactive scam-awareness drills (filterable by `difficulty`).
- `GET /api/drills/{drill_id}` — Retrieve single drill scenario.
- `POST /api/drills/{drill_id}/attempt` — Submit decision option and receive scored feedback + safety procedure.
- `GET /api/drills/progress` — Completion and score breakdown.
- `GET /api/analytics/overview` — Real-data KPIs, risk distribution, signal frequency, and recent activity.
