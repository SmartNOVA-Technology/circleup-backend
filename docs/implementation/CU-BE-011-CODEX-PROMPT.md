# CU-BE-011 — Private Direct Messages, Consent, Blocking and Reporting

You are implementing CircleUp backend in **only** the independent `circleup-backend` Git repository. Do not create a monorepo, frontend or management-dashboard code here.

## Preconditions and authority

1. Read `CODEX-START.md`, `docs/governance/LOCKED-RULES.md`, `docs/governance/CU-BE-010-CHAT-POLICY-v3.4.md`, `docs/governance/CU-BE-011-DM-POLICY-v3.5.md`, `docs/governance/CU-BE-011-RULE-TRACEABILITY.md`, v3.2 communications specifications, latest Prisma schema/migrations, chat implementation, customer authentication, workspace membership and notification/outbox code.
2. Inspect the actual repository, existing Prisma models, Socket.IO gateway and API contract; identify any pre-existing DB constraint or state compatibility issue. The approved **v3.5 CU-DM rules** govern DMs. Do not silently change previously locked product behavior.
3. Confirm CU-BE-010 test evidence, including the pending *configured development database migration eight*. Do not apply migrations to any configured database without the existing inspect/back-up/rehearse/authorized-deploy workflow. Disposable PostgreSQL tests are allowed.

## Implementation scope

### A. Consent-gated direct conversations
- Initiate a first-contact DM request only when two distinct, eligible active customers share a currently active workspace, with both memberships active and no block.
- Recipient accepts/declines; until accepted, neither may send ordinary messages, subscribe to the thread or reveal conversation data.
- Canonical unordered-pair uniqueness under concurrent requests; prevent duplicate conversations, self-DMs and request replay.
- Accepted conversations can continue after workspace departure, unless blocked or account restrictions apply. New requests still need a shared active workspace.
- Do not introduce public user directory, contact import or unauthenticated search. Limit recipient selectors to eligible active workspace member projections.
- Do not invent an undocumented consent-reset/cooldown/expiry bypass. Preserve historical request/decision evidence with minimal exposure.

### B. Blocking
- Block/unblock endpoints and query controls; immediately prevent blocked interaction, subscriptions, replay, delayed DM previews, requests and messages.
- Unblocking never automatically reopens a blocked/closed thread or bypasses consent. If reopening requires an unapproved interaction policy, implement a fail-closed state and record the product decision needed.
- Avoid leaking who blocked whom through public errors; maintain internal audit.

### C. Direct messages and lifecycle
- Participant-only list/get messages and history, cursor/unread semantics, same-conversation replies and reaction controls consistent with approved foundational chat behavior.
- Author edits within 15 minutes using server/database clock and optimistic versions; no-op requests do not fabricate revisions; soft deletion yields a tombstone.
- Per-user hide/unhide of conversations must not change other participant visibility. Preserve account/deletion restrictions.
- On reconnect, fetch authorized current projections and replay only events still visible to that customer; deduplicate idempotent sends/retries.
- Do not add file attachments or calls in this ticket.

### D. Abuse reports and narrow evidence
- Implement participant report intake and sufficient audit metadata, honoring rate and payload limits; no private message content in generic notifications/logs.
- Restrict moderation evidence strictly to reported content and documented purpose-bound case access, with explicit staff authorization and audit. If management case roles/procedures are not yet approved, do not create broad case browsing or override routes; deliver report intake and document gated case-read work.
- Workspace OWNER/ADMIN never gain DM view rights solely through workspace roles; even SUPER_ADMIN does not get an unscoped DM browser.

### E. Realtime and notification integration
- Reuse verified customer-session validation and Socket.IO patterns from CU-BE-010. Authenticate subscriptions/operations, check both participants and block state on delayed delivery and reconnect, revoke access promptly on account restriction/block.
- Use transactions for DB state changes, audit and outbox publication, and use allowlisted minimal event payloads.
- Define precise inbox/unread and DM event schemas; keep email/push off unless approved. Wire in-app notifications only where recipient/category and safe previews are approved. No external provider activation.

### F. Database schema and versioned migrations
- Reuse current DM participant/conversation/message/cursor/react/block/report models when possible; inspect original SQL-only constraints before migration.
- Keep exactly two distinct participants, canonical pair uniqueness, same-conversation reply/cursor relationships, sender idempotency and restrictive identity FKs.
- Add minimal fields/constraints for consent decisions, per-participant hide, moderation evidence or blocks only if required. Write **additive, versioned migrations** and explain schema diffs, legacy behavior, PII and rollback conditions.
- Existing SQL integrity guards must not be weakened. Do not backfill uncertain history or fabricate consent/retention.

### G. REST and socket contracts
- Implement versioned /api/v1 endpoints for eligible DM request/accept/decline, list/open/inspect conversations, participant messages, author edit/delete, reply/reaction/read states, per-user hide, block/unblock and report intake. Derive precise routes from existing conventions, not this list alone.
- Request DTOs are strict, response projections minimal; correct status/error/409 handling; separate customer/staff token audiences.
- Generate and validate OpenAPI **and** versioned Socket.IO event catalog; reconcile with current consolidated API route inventory without changing unrelated endpoints.

## Mandatory tests

Use **real disposable PostgreSQL** and HTTP/Socket.IO integration tests, not only mocks. Cover:
- Distinct participant and canonical-pair concurrent creation; first-contact shared-active-workspace requirement; request/accept/decline idempotency and replay.
- No pre-acceptance content exposure, no self-DM; post-departure continuation for accepted DMs and failure of new requests without current shared membership.
- Block under concurrent send/subscription, immediate query/delivery filtering, no unblock auto-reopen, no role escalation or workspace OWNER spying.
- Sender-only edits in 15-minute window, version races, idempotent resend, soft-delete tombstones, read cursors/replies/reactions scoped to exact conversation.
- Per-participant hide without altering the other's experience; membership/account/suspension changes; cross-tenant leaks; error/DTO/PII minimization.
- Report intake, safe evidence scope, no unrestricted management staff browsing, transactional audit/outbox rollback; reconnect and delayed-event eligibility checks across two simulated instances.
- Migration upgrades/fresh deployment/drift/repeat deploy and all previously passing foundation/domain/auth/management/workspace/plans/assistance/notification/chat/contracts tests.

## Completion report and stop condition

Run Prisma format/validate/generate, disposable versioned migrate deploy/status/drift/redeploy, relevant upgrade fixtures, build/typecheck, lint/format, all tests, OpenAPI/socket drift, dependency audit, git diff check. State exactly what executed; don't claim provider delivery or production validation.

Deliver implementation file inventory, model count/migration count, API/socket operations, versioned contracts, rule-to-test matrix, real executed results and updated BACKEND-EXIT-GATES.md. State unresolved consent reopening, detailed moderation case/appeals, retention/erasure/legal hold and production infrastructure work separately.

**Stop after CU-BE-011.** Do not implement CU-BE-012 secure files, v1.1 voice/video, frontend apps or unapproved management features.
