> **v3.2 scope amendment:** Before starting, read `communications/00-INDEX.md` and `communications/06-THREE-REPO-CODEX.md`. MVP now includes chat attachments and private 1:1 DMs. Calls are v1.1 only.

# Codex starter — circleup-backend (independent repository)

You are implementing ONLY the NestJS API in its own repo. Read `../governance/LOCKED-RULES.md`, `../governance/RELEASE-GATES.md` in handoff package, then copy canonical specs into your repo's docs folder. Do not assume customer workspace OWNER is staff SUPER_ADMIN.

## Tickets, stop at each gate

- CU-BE-001 bootstrap NestJS + typed config + Docker Postgres + CI + health checks. Commit setup.
- CU-BE-002 copy Prisma draft; pin/install version; run format/validate. Fix schema problems minimally, report diffs; generate migration and DB tests. Do not fake validation.
- CU-BE-003 customer User/Profile/auth, verify tokens, secure session rotation and account lifecycle; tests.
- CU-BE-004 staff identity, seed-from-env one-time bootstrap, MFA first-login; separate auth audience/sessions; staff permission tests.
- CU-BE-005 workspace/membership/invites/ownership lifecycle; authorization/tenant isolation tests.
- CU-BE-006 plans/task requirements/status/soft deletion/audit; structured DTO tests.
- CU-BE-007 volunteer atomic claim, assistance request helper accept, admin decision, 24h job, cancellation, notifications; concurrency tests.
- CU-BE-008 outbox, notifications, uploads, observability and consent/legal retention hooks.
- CU-BE-009 produce complete OpenAPI YAML + generated clients; freeze contract version to integrate frontends.

## Guard rules

- Customer endpoints `/api/v1/...` accept customer credentials only; management `/api/v1/management/...` accept staff credentials only.
- All mutations use field-specific DTO allowlists; reject unknown fields and cross-workspace access; no frontend role trust.
- Atomic request transitions and audit/outbox writes; idempotency keys for retryable side-effects; notifications redact PII.
- The initial SUPER_ADMIN credentials are **only** env-backed; never log or hardcode them, never auto-run seed on API boot. Mandatory first-login rotation + verified MFA.

## Run locally (after scaffolding; illustrative commands)

`pnpm install` → `pnpm exec prisma format` → `pnpm exec prisma validate` → `pnpm exec prisma generate` → `pnpm exec prisma migrate dev --name init` → `pnpm test` → `pnpm test:e2e`.
Report actual command output, status and failures.
