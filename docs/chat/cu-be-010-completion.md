# CU-BE-010 completion report

Date: 2026-10-25. Status: implemented for review; not production release approval. Work stops at CU-BE-010.

## Delivered

- `src/modules/chat/`: typed controller/DTOs, shared epoch/admission evaluator, transactional service and authenticated Socket.IO gateway. Sixteen REST operations; message replies/reactions/read state, optimistic author edits/deletes, report-only evidence/moderation, policy disclosure and durable realtime recovery.
- `prisma/schema.prisma` and `20261025000400_workspace_chat/migration.sql`: seven additive models (47 total), scoped nullable epoch relation, versions/revisions, immutable policy epochs and admission evidence, report uniqueness, SQL clock/context guards and indexes. Seven predecessor migrations preserved. Migration eight is transactional and non-destructive; legacy messages with unknown eligibility remain quarantined rather than assigned invented permissions.
- Invitations: current policy/scope/version preview, recorded recipient review and atomic acknowledgment/acceptance. Notification integration: safe-ID outbox, mandatory policy disclosures, external CHAT email suppression pending policy approval.
- Pinned Socket.IO/client 4.8.4; PostgreSQL rolling rate events and shared expiring socket leases; cross-instance functional tests. Existing Prisma 7.10.1 configuration and adapter conventions remain compatible and unchanged.
- Versioned REST artifacts (100 business + two liveness operations), explicit socket catalog, ERD/schema/field-level PII register, migration/role/behavior documentation and exit-gate updates. Expected handoff paths now have aliases to the original approved documents.

Rule-by-rule traceability, exact semantics and engineering protections: [implementation notes](cu-be-010.md). Roles: [permission matrix](roles.md). Migration/preflight: [database notes](../database/chat-migration.md).

## Executed verification

| Check | Actual result |
| --- | --- |
| Prisma format / validate / generate | Passed with installed 7.10.1 |
| Fresh disposable migration application | All eight versioned migrations applied |
| Legacy upgrade rehearsal | Seven predecessors plus synthetic legacy domain/chat records upgraded to eight; original message retained, unknown historical eligibility excluded |
| Disposable migrate status | Up to date |
| Prisma-supported drift detection | No difference; custom triggers/expression indexes additionally reviewed/tested, not certified by schema diff |
| Repeated disposable deployment | No pending migrations |
| Configured development migrate status | Executed: only migration eight pending; no configured-target deployment/reset/restore performed |
| Foundation/customer/management units | 19 passed |
| Contract reconciliation | 19 passed; original six domain checks retained and chat added |
| PostgreSQL adapter/connection | 1 passed |
| Domain PostgreSQL integrity | 25 passed |
| Customer authentication HTTP | 19 passed |
| Management authentication HTTP | 18 passed |
| Workspace HTTP | 22 passed |
| Plans/tasks HTTP | 28 passed |
| Assistance/worker HTTP/process | 24 passed |
| Notifications/outbox HTTP/process | 20 passed |
| New chat PostgreSQL/HTTP/websocket | 29 passed |
| Combined executed automated tests | **224 passed: all prior 195 plus 29 chat tests; no skipped tests in these runs** |
| Build / TypeScript / ESLint | Passed |
| Prettier format check | Passed; original approved policy formatting preserved |
| OpenAPI generation / validation / drift | Passed; actual Express/Nest registrations match 100 business + two liveness operations |
| Socket contract conformance | Received events checked against versioned catalog in real two-instance test |
| Dependency audit | Full and production-only audits: zero reported vulnerabilities |
| Git diff whitespace check | Passed; existing unrelated workspace changes retained |

`npm run test:all` isolates suites because existing assertions use database-wide counts and upgrade fixtures. `npm run test:chat` rehearses seven-to-eight upgrades on its own disposable database. Boundary fixtures temporarily disable the creation-time guard **only inside explicitly disposable synthetic tests**, restore it before commit and exercise the real guard separately. No such operation ran against the configured application database.

Tests cover GROUP/BUSINESS defaults, prospective narrower/broader epochs, rejoin admissions, RECENT boundaries, reply/cursor/reaction privacy, author edit boundaries and version races/no-ops, original send retry after editing, tombstones/revisions, scoped moderation and reversal/denial audit, invitation races/current acknowledgment, Unicode/control validation, account-wide rate races, five coordinated sockets, cross-node delivery/reconnect, session/membership/account/lifecycle revocation, SQL invalid writes, transactional rollback and safe delayed dispatch.

## Compatibility and limitations

Invitation routes/token format remain; clients must now preview before accepting. Unchanged initial-policy legacy clients can accept with token after recorded preview. After any policy change, explicit matching historyPolicyVersion is required as well. Previously direct-without-preview acceptance now returns 409 intentionally. Prior workspace tests retain all cases/assertions with preview setup and the expanded preview allowlist. The canonical contract is v0.10.0; v0.9.0 filename remains a documented generated compatibility alias to current content rather than an immutable snapshot.

Transport authorization is rechecked at operations/emissions. Healthy-node subscription cleanup polls every 500 ms; physical network delivery/device cache erasure cannot be instantaneous guarantees. Leases expire after 15 seconds; outages fail closed. PostgreSQL polling and workspace transaction serialization have functional two-instance evidence (separate Nest HTTP servers/pools in one local test process, not separate hosts), **no production capacity/failover benchmark**. Clients must acknowledge/deduplicate events, retain an authorized event cursor, fetch current message projections and discard revoked/expired cached history.

Moderation context is exactly the reported message, with zero surrounding history. No unrestricted case history, general staff browsing, physical purge, appeal system or compliance override is inferred. Normal views never return previous revisions. Restricted revision/report/audit text needs approved custody, retention and legal handling before real user data.

## Remaining gates and recommendation

- The configured development target is unchanged and migration eight is pending. Require fresh identification/data inspection, verified private backup and controlled reviewed application before using this code there. The previous seven-migration initialization blocker stays RESOLVED.
- Production migration/lock/index/rollback review, recovery drills, least-privilege runtime roles, secret custody/rotation, TLS/proxy/connection abuse defenses, monitoring and deployed capacity/failover remain open.
- Retention/erasure, legal holds and backup disposal, formal evidence access/appeals/evidence retention, private revision custody and external chat notification defaults remain unapproved release gates. CHAT external email is suppressed, not represented as delivered.
- Files need their own approved providers/scanning/type/size/quota controls. DMs need consent/eligibility, departure/continuation and block/reopen rules. Frontend cross-repository E2E, remote CI and production operations were not executed; no production infrastructure changed.

Recommend CU-BE-011 private DMs **after review of this report and approval of DM-specific policies**. Preserve two distinct customers, canonical pair uniqueness, purpose-bound report evidence and no workspace-owner/staff eavesdropping. Do not combine unsafe files/calling into that ticket. No CU-BE-011 code has been started.
