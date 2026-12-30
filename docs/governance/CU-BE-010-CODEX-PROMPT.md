# Codex implementation ticket — CU-BE-010 Workspace Chat, Realtime and Moderation

You are working ONLY inside the existing independent `circleup-backend` Git repository. Do not create user/management frontend folders or a monorepo. CU-BE-001 through CU-BE-009 have been reported completed. Keep all prior customer and ManagementStaff authentication, permissions, 40-model Prisma foundation (unless a justified additive schema migration is needed), existing seven migrations, audited transactions, notification workers and the **195 previously reported passing tests**.

## A. Stop-and-read gate
1. Read `CODEX-START.md`, `docs/governance/LOCKED-RULES.md`, the full v3.2 communication approvals, prior v3.3 chat amendment, current schema/migrations, workspace APIs, assistance and notification modules, and **`docs/governance/CU-BE-010-CHAT-POLICY-v3.4.md`**.
2. Treat v3.4 as authoritative specifically for workspace chat history, changing policy, rejoining, deletion, moderation, invitation disclosure, limits and realtime authorization. Preserve attachment and direct-message approvals as later milestones. Use v3.4's unique IDs; do not overwrite/reinterpret earlier colliding `BR-CHAT-001/002` labels.
3. Inspect actual code and migration state before making changes. If a locked rule cannot be implemented safely or a required external policy is absent, report the concrete blocker and stop only that portion; never silently invent data-sharing or retention policy.

## B. Scope and module boundaries
Implement one private workspace chat room for each active GROUP/BUSINESS workspace. Add production-oriented NestJS `ChatModule`: typed controllers, service, authorization/visibility policy, WebSocket gateway, validation, versioned events, tests, and controlled reporting/moderation. Do not implement DMs, file uploads/downloads, voice/video, broad staff content browsing or frontend applications here.

## C. Persistence and history-policy evaluator
- Reconcile current ChatRoom/Message/Reaction/ReadCursor/Report models (use actual names) and SQL guards against approved policy.
- Add minimum necessary typed policy fields and immutable effective-time epochs; preserve evidence of historical membership admissions. Use `FULL_AVAILABLE` default for GROUP, `FROM_JOIN` for BUSINESS; OWNER may configure `FULL_AVAILABLE`, `FROM_JOIN`, `RECENT_30_DAYS`.
- Evaluate visibility **per message and policy epoch**, intersecting the current member admission period, applicable epoch's restrictions, 30-day moving window if selected, and privacy/deletion/moderation restrictions. Broadening applies only to messages sent after transition; narrowing likewise applies prospectively while legitimately previously visible history is not silently revoked. Historical changes may not grant earlier access just by mutating one workspace field.
- Upon leave/remove/suspend, deny reads and terminate sockets immediately. Rejoin starts a new current admission for FROM_JOIN while permitted full-history still works. No staff or cross-workspace access.
- Review SQL-only scoped reply/cursor/ownership constraints; preserve and extend them. Use versioned migrations with non-destructive upgrade handling; do not overwrite old migrations or fabricate legacy epochs/history.

## D. Messaging REST and realtime
Implement versioned REST routes under `/api/v1/workspaces/:workspaceId/chat` for room context, cursor-paginated message list, sending, author edit, author soft-delete, replies, reactions, read cursor/unread and history-policy get/change as authorized. Determine precise endpoint paths from existing conventions, document choices in generated OpenAPI.
- Authenticate active customer and active membership on every request. `OWNER`/`ADMIN` workspace role is not platform staff authority.
- Messages: text max 4000 Unicode code points; reject invalid/empty bodies; 30 sends per rolling minute/account; pagination default 30 max 100. Reactions unique user+emoji+message; reports max 10/hour/account. Enforce in database/shared limiter as appropriate with concurrency-safe logic.
- Author edits only within 15 minutes by DB time with optimistic version precondition, revision audit and idempotent unchanged edits. Author soft deletion only while current membership and message-visibility entitled. Return `Message deleted` tombstones, not original text.
- Socket.IO may be used if compatible with the project. Implement authenticated handshake, maximum five live customer connections across instances, authorized room join, reconnect/cursor recovery and outbound delivery rechecks. Explain distributed connection-cap implementation and adapter requirements; do not claim multi-node guarantee without a real shared counter/coordination mechanism.
- Deliver versioned, minimal, safe events; avoid private content in subscription errors, unread counts, unauthorized replies or notification previews. Use existing transactional outbox and audited event boundaries rather than emitting uncommitted changes.

## E. Moderation and invitations
- Active OWNER/ADMIN can review **reported** messages in their workspace only and hide/unhide them with audited case-scoped evidence access. A reviewer lacking normal message-history entitlement may see only the specifically reported message and narrowly necessary bounded context within the case, never unbounded room history or private DMs. No permanent purge/edit of others' original text.
- Audit evidence view, hide/reverse, and unsuccessful authorization attempts as supported by current audit conventions. Do not implement unapproved staff content browsing, appeal/physical-erasure TTL or global moderator powers.
- Invitation preview displays policy name/scope. If policy version changes after preview, acceptance requires new acknowledgment and atomic version check. Preserve existing verified-email/single-use invitation semantics and backward compatibility of current endpoints; update DTOs/contracts as needed.
- Archived rooms read-only for eligible members; deleted workspace inaccessible. Changes of state revoke subscription/write access. Legal holds/deletion exceptions remain policy gates.

## F. Notifications
- Add strictly scoped chat event categories to the existing notification/outbox system if compatible with approved preferences; ensure recipient eligibility and message visibility are rechecked at dispatch time. Do not dump message body into broadly visible payloads, logs or generic emails. If an event category/template requires unapproved product policy, record the gap and exclude it safely from external dispatch.

## G. Acceptance tests
Run real PostgreSQL migration/HTTP tests and authenticated websocket tests wherever feasible, covering:
- GROUP vs BUSINESS defaults and policy options; policy epoch change (broader/narrower) with non-retroactive behavior; RECENT_30_DAYS and window boundaries; join/rejoin across epochs; removal/suspension immediate revocation; archive/delete read-only/inaccessible.
- Author edit at exact 15-minute boundary using DB time, concurrent version mismatch, idempotence, cross-author rejection; tombstones and retained audit evidence.
- Replies/reactions/read cursor that cannot reveal a hidden message or advance through invisible history; pagination and unread counts privacy.
- Report submission/report limits, report-only OWNER/ADMIN moderation with narrowly scoped evidence, hide and reversal audit, cross-workspace and staff access denial.
- 4000 Unicode-code-point boundaries including emoji, send rate limits 30/min, report 10/hour, max 5 sockets/user, 30 default/100 max page; race/concurrent limit attempts and clean disconnections.
- Socket handshake, room join, reconnect, event replay/resume, token/session invalidation, member removal, horizontally coordinated caps if claimed; worker delayed notification does not leak content.
- Duplicate idempotent writes, PostgreSQL constraints, transaction rollback if audit/outbox fails; prior suites unchanged.

## H. Release gates and validation
- Do not treat the configured local DB as disposable: it was initialized with seven reviewed migrations and may have evolved. Take a new inspection/backup before changing it; apply migrations first to disposable local DBs. Never `db push`/reset production or silently migrate configured app DB.
- Run Prisma format/validate/generate, migration status/upgrades/repeat deploy/drift; all existing 195 tests plus new focused ones; build/typecheck/lint/format; OpenAPI generation/validation/drift; websocket event catalog and conformance tests; dependency audit and git diff check.
- Update generated ERD, PII register, versioned OpenAPI, backend exit-gate register, role matrix, policies and documentation aliases. Distinguish code verification, simulated gateways, and production evidence.
- Retention, backup erasure, evidence appeals, storage provider, live email and production operations remain **open gates**; do not mark as approved.

## Completion report
List files/migrations, endpoint and socket contracts, exact behavior and rule traceability, all executed test counts, performance/scaling limitations, unresolved policy gates, any compatibility changes, and recommended CU-BE-011 private DMs scope. STOP after CU-BE-010.
