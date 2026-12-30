# CU-BE-012 — Secure Files, Chat/DM Attachments and Task Resources

You are implementing **CircleUp backend only**, in the existing independent `circleup-backend` Git repository. `circleup-users-frontend` and `circleup-management-frontend` are separate repositories and out of scope.

## Preparation and authority
Read `CODEX-START.md`; `docs/governance/LOCKED-RULES.md`; `docs/governance/CU-BE-010-CHAT-POLICY-v3.4.md`; `docs/governance/CU-BE-011-DM-POLICY-v3.5.md`; this new `docs/governance/CU-BE-012-FILE-POLICY-v3.6.md`; `docs/governance/CU-BE-011-DM-RATE-ADDENDUM-v3.6.md`; current `docs/governance/BACKEND-EXIT-GATES.md`; the actual Prisma schema/migrations/SQL triggers; customer and management guards; chat/DM controllers/Socket.IO; notification/outbox code; and `docs/contracts/CU-BE-012-FILE-API-DESIGN.md`.

Use **latest explicit user approvals** as authority. Never weaken historical rules to pass tests. If an operation lacks an approved policy, fail closed and record the decision; do not assume vendor/configuration/retention sign-off.

## Starting baseline
CU-BE-011 reported **47 Prisma models, nine migrations, 124 business REST operations + two health aliases, 254 executed tests**. Verify actual repository status rather than assuming those numbers remain current. The configured development database reportedly has migration nine pending; do not migrate/reset/restore it without a separately authorized inspection/backup/rehearsal procedure. Use disposable databases for this ticket's tests.

## A — Apply approved DM rate decision
Implement **CU-DM-009** (10 first-contact DM requests per rolling 60 minutes, per sender), using existing persistent shared limiter or minimal equivalent. Make `DM_REQUESTS_PER_HOUR=10` explicit in example/development config; validate correct configuration, shared-node atomicity, safe 429 and recovery. Distinguish new requests from accepted conversation messages. Do not invent DM reopening or repeat cooldown.

## B — Implement secure file-service primitives
Implement a NestJS file/attachments module with adapter interfaces for **private S3-compatible object storage and trusted malware scanning**. Enforce 25 MB per-file maximum, allowlisted seven formats and verified content. Do not enable public uploads, raw object keys, user-controlled READY states or scanning bypasses. Avoid full file buffering in API memory. Create upload intent, atomic quota reservation, private store, finalize and object existence/size/digest verification, durable scan transition, idempotent retry, visibility only after a trusted CLEAN outcome. Scanner unavailable/inconclusive: remain quarantined/fail closed. Use disabled-by-default external adapter settings until vendor/credentials are separately approved. Implement local controlled test adapters; never treat them as production AV.

## C — Access control and binding
Bind READY files to at most five attachments per **chat or DM message**, and support authorized task supporting resources, with separate policy-gated task count if needed. Validate full parent-context identity and permissions on every operation. Preserve GROUP history epochs, BUSINESS from-join restrictions, admission periods, message edits/tombstones, moderation hides, DM consent/blocks/closures, archived/deleted parent lifecycle and task roles. Protect previews/downloads with authorization-aware, short-lived signed capabilities or safe server streaming, no direct public buckets. Handle soft deletion and hold restrictions; do not implement unauthorized physical purge. File content may contain PII; redact logs, telemetry and events.

## D — Database/worker and contracts
Inspect actual models, relationships, unique checks, triggers and indexes. Add only needed validated Prisma fields/models and additive versioned migrations; preserve SQL-only integrity and old migrations. Provide durable scan/reconciliation jobs with leases/retries/restart behavior, no in-memory-only state. Synchronize storage metadata, quotas, message/task binding and audit/outbox transactions. Document how to reconcile failed uploads, orphaned objects, blocked downloads, double callbacks, and cleanup behind approved retention policies. Extend REST/OpenAPI and Socket event catalog only where implemented, preserving backend contract conventions and existing paths.

## E — Automated verification
Add real PostgreSQL + HTTP authorization and concurrency tests for: DM ten/hour rolling boundaries; multiple senders/nodes; allowed/disallowed file formats and MIME mismatch; oversized streaming; file content scan timeout/error/rejected/clean; disabled provider fail-closed; tampered object identity; concurrent quota overrun; upload finalization/replays; five-attachment race; cross-workspace/chat epoch/invitation admission; DM blocked/nonparticipant; departed/suspended customer; unauthorized task actor; deleted/archived/tombstoned parent; signed URL leakage and replay/expiry where supported; deletion/restore; audit/outbox rollback; persistent scan worker restart/parallel workers.

Keep all previous suites intact. Run and record Prisma format/validate/generate, disposable fresh and upgrade migrations, migrate status/diff/redeploy, unit/domain/auth/management/workspaces/plans/assistance/notification/chat/DM/new attachment tests, build/typecheck, lint/format, OpenAPI generation/validation, dependency audit, git diff check. Be explicit if a test is skipped or provider remains disabled.

## Deliverables
1. New module and approved policies wired into code; 2. secure upload/scan/bind/download API; 3. DM request cap enabled under approved configuration; 4. schema/migration diffs and PII register; 5. unit and real PostgreSQL test evidence; 6. worker/deploy docs; 7. generated OpenAPI/socket changes; 8. updated BACKEND-EXIT-GATES.md with OPEN, VERIFIED LOCAL and RELEASE BLOCKER statuses; 9. CU-BE-012 completion report including unresolved vendor/legal/ops details.

**Stop after CU-BE-012. Do NOT implement voice/video calls, frontend applications, broad staff content access, arbitrary file search, retention purge, or unrelated product features. Do not claim production readiness.**
