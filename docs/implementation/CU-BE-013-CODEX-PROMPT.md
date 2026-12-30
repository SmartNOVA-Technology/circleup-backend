# Codex Ticket CU-BE-013 — Task Discussions, Reporting, Moderation and Appeals

Work ONLY in `circleup-backend`. This is not a monorepo. Do not touch independent `circleup-users-frontend` or `circleup-management-frontend` repositories.

## Preparation
1. Read `CODEX-START.md`, `docs/governance/LOCKED-RULES.md`, `docs/governance/CU-BE-013-LOCKED-POLICY-v3.7.md`, the latest chat (v3.4), DM (v3.5), files (v3.6), staff management (v2.8/2.9) rules and `docs/governance/BACKEND-EXIT-GATES.md`.
2. Inspect implemented Prisma 7.10.1 schema (reported 50 models, 10 migrations), NestJS services, task authorization, chat/DM reports, file access, staff role guards, audit/outbox, OpenAPI generation and automated suites.
3. Verify the configured local database migration status READ-ONLY. Report migrations 9/10 as pending if they remain pending. **Do not migrate that configured target** as part of this implementation ticket without the separate reviewed safety procedure. Use disposable local databases for migration and integration tests.
4. Identify policy gaps/contradictions; preserve locked decisions and fail closed for unapproved operations. Document any proposed schema additions and why each is necessary.

## Implementation scope
A. Task discussions: authenticated list/add/read/comment edit-within-15-minutes/soft-delete; role and lifecycle checks; optimistic versions; authenticated safe pagination; author/edit/audit fields; integrate approved task supporting resources through already implemented scanned READY-only file workflow. Readers include all active workspace members; writers are creator, primary assignee, explicit collaborators and workspace OWNER/ADMIN. A commenter does not acquire task edit/status powers.

B. Report intake and case lifecycle: build narrow report case records/references for supported chat, DM and task-comment items; avoid copying private contents to generic events, logs, notifications or analytics. Reject arbitrary item/context IDs and cross-tenant references. Distinguish customer/workspace report submission from platform staff case workflows. Do not retroactively broaden workspace moderation's evidence window.

C. Management case authorization: SUPER_ADMIN all supported internal moderation operations, ADMIN authorized report review/actions/resolution and eligible appeal review, OPS operational non-content metadata, CUSTOMER_SERVICE support intake/escalation. Enforce independent staff auth/MFA, permissions, case scope, purpose and access audit; never confer DM access through a workspace role. Do not invent staff content-browsing endpoints. If exact access for a proposed case action has not been approved, do not implement it.

D. Moderation actions and appeals: implement narrowly scoped case decisions, hide/unhide or reversible actions when applicable, immutable decision history, user appeals, distinct reviewer where available, audited reversal and privacy-safe notification intents. If an independent appeals reviewer is unavailable, keep appeal pending/escalated rather than falsely marking independent review. Don't invent automated bans, full purge, blanket snooping or SLAs.

E. Privacy: preserve source message revisions, legal-hold boundaries and soft deletion; report/evidence sensitive body access must be purpose-bound and logged. Do not choose retention duration, physical erasure, global search, legal interpretation, or broad exception routes. Add unresolved items to exit-gate register.

## API, schema and transactions
- Define explicit versioned REST routes, DTO allowlists, PII-safe response projections, role/audience guards and complete OpenAPI contracts.
- Add the smallest necessary additive Prisma models/fields and versioned PostgreSQL migration. Preserve earlier migration SQL/checksums, existing 50-model baseline and DB constraints; model count may increase only if justified.
- Reuse deterministic locks, bounded retries, optimistic concurrency, audit/outbox publication and safe no-store controls. Authorization must be enforced on REST, any socket event and delayed outbox publication.
- Preserve approved history/DM/blocking rules. No file provider activation or scanner bypass.

## Tests and validation
- Add actual disposable PostgreSQL + HTTP tests for task participant write vs workspace read, nonparticipants, creator vs assignee permissions, comment 15-minute boundary, soft-delete, version race, archived/deleted task states, tenant isolation, reported evidence isolation, staff roles, missing MFA, support escalation, moderation audit and reversal, appeal independent reviewer selection, no alternative-reviewer behavior, refusal of broad DM access, notification minimization, attachment READY-only binding and transactional rollback.
- Preserve the **318 previously reported** tests, and execute the full suites with new cases. Verify Prisma format/validate/generate, disposable migrate/deploy/status/drift/redeploy, build/typecheck, lint, formatting, OpenAPI generate/validate/route drift, dependency audit and git diff checks. Report actual passes, skips and blockers accurately.
- Do not claim real production access reviews, provider delivery or legal sign-off.

## Completion report
Report files changed, route/API inventory, migrations and validation evidence, behavioral policy matrix, added tests and full count, updated docs/ERD/PII register, unresolved decisions, exit-gate changes, and proposed next backend milestone. Stop after CU-BE-013. Do not implement voice/video or either frontend.
