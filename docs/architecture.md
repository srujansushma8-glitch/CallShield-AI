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

## 3. Database Schema Summary

- `users`, `user_sessions` (Argon2id password hashes; SHA-256 hashed server-side session tokens)
- `family_groups`, `family_members`, `trusted_contacts` (role-based access: `admin` / `member`, per-member `rotation_counter`)
- `safe_word_credentials`, `challenge_questions`, `verification_attempts` (salted HMAC-SHA256 digests, cooldowns)
- `proof_verification_events` (Proof-of-Person audit history without stored codes or secrets)
- `action_approvals` (Guardian Co-Approval requests with cooling-off timer and 24-hour expiry)
- `scans`, `detected_signals`, `incidents`
- `drill_scenarios`, `drill_attempts`
- `audit_logs`, `voice_analyses`
