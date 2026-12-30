# CircleUp — CU-BE-012 Codex Package v3.6

Status: business policy APPROVED; implementation NOT STARTED. Date: 2026-10-25.

This is a **backend-only** handoff for `circleup-backend`, an independent repository. Nothing in this ZIP changes the user's local repository automatically.

## Installation
Copy `docs/` into the existing backend repo, preserving paths. Never overwrite newer repository code, locked rules or approved policies. Read the new governance amendment, DM rate addendum, architecture/contract and implementation prompt in that order. Earlier v3.4 chat and v3.5 DM requirements remain binding.

## Approved scope
- CU-DM-009: ten first-contact DM requests per hour per sender, *not* ten chat messages/hour.
- CU-FILE-001–010: private S3-compatible storage, specified allowlist, 25 MB maximum per file, up to five attachments per chat/DM message, 500 MB free-user storage quota, mandatory malware scanning, authorization on previews/downloads and soft deletion.
- Task-supporting attachments use the same secure file pipeline; do not silently assume they share the five-per-chat-message limit.
- Calling is v1.1, not MVP 1.0.

## Explicit non-approvals / release gates
No storage vendor, scanner vendor, signed URL lifetime, retention/physical purge interval, file quota for premium/organization storage, file count on task comments, or live provider credentials were approved. Select adapters and fail closed, or document a narrow reviewed implementation default without presenting it as user approval. Generic in-process/mock scanning **must never** make real user uploads READY. No production activation without privacy, scanning and incident/ops controls.

## Repo destinations
- `docs/governance/CU-BE-012-FILE-POLICY-v3.6.md`
- `docs/governance/CU-BE-011-DM-RATE-ADDENDUM-v3.6.md`
- `docs/contracts/CU-BE-012-FILE-API-DESIGN.md`
- `docs/implementation/CU-BE-012-CODEX-PROMPT.md`
- `docs/implementation/CU-BE-012-ACCEPTANCE-CHECKLIST.md`

The existing backend exit-gate register remains mandatory, and no frontend work begins before its backend review.
