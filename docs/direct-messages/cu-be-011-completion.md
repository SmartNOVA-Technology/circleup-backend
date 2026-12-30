# CU-BE-011 completion report

Date: 2026-10-25. Status: approved private-DM core implemented for review, with explicitly fail-closed policy/operational branches. This is not production release approval. Work stops after CU-BE-011.

## Delivered implementation

- `src/modules/direct-messages/dm.service.ts`: shared-workspace first contact, recipient decisions, canonical race-safe consent/conversation creation, accepted departure continuation, independent private blocks/sticky closure, personal inbox hiding, scoped messages/replies/reactions/read state, author versions/revisions/tombstones and safe report intake.
- `dto.ts`, `dm.controller.ts`: strict customer-only inputs and minimal projections; 24 REST operations. Recipient selection is fenced through an authorized member projection before pair-wide identity lookup and rechecked atomically after locks. No directory, staff browser or permission-by-workspace-role exists.
- `dm.realtime.ts` plus existing `chat.gateway.ts`/`chat.module.ts`: reuse one authenticated Socket.IO server/connection cap, PostgreSQL leases, committed outbox/replay, ACK/receipt deduplication and emission-time identity/participant/consent/block checks. Separate request-status and accepted-conversation streams have exact versioned payload contracts.
- `prisma/schema.prisma`, `20261025000500_private_direct_messages/migration.sql`: four additive nullable scalar fields plus relations, unique canonical request/proof bindings, managed consent/state/message/block guards and conversation feed index. **47 models, nine migrations.** All eight predecessor SQL files still checksum-match the configured database.
- Customer/audit/outbox integration: all state changes transactional, block audit records affected closure/cancellation IDs, report audit binds message version/status. Generic payloads never contain bodies/reasons. DM email is suppressed and no new generic inbox/mention/mute/provider policy is invented. Own DM request/conversation/unread APIs are implemented.
- `environment.ts`, `.env.example`: explicit DM_REQUESTS_PER_HOUR configuration gate; no production default. Existing compatible account-wide message/report/socket protections are shared across domains. `common/http.ts` applies no-store to private DM responses.
- Test/contract tooling: disposable eight-to-nine legacy fixtures, 30 new real integration cases, all baseline suites, canonical REST v0.11.0, eight domain documents, socket catalog/conformance, generated ERD/schema/field PII inventory and release-gate updates.

Rule evidence: [traceability](traceability.md), [permission matrix](roles.md), [behavior and configuration](implementation.md), [migration and legacy handling](migration.md).

## API and socket contracts

Canonical artifact: `../contracts/circleup-api-v0.11.0.json`: **124 business + two liveness routes**, including **24 DM operations**. Domain: `../contracts/dm.openapi.json`. Existing URL paths remain unchanged. Older v0.9.0/v0.10.0 filenames are documented generated aliases to current content; info.version is authoritative, not an immutable historical snapshot.

All following routes are under `/api/v1/dm`:

| Area              | Operations                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Requests (6)      | POST/GET requests; GET requests/:requestId; POST requests/:requestId/accept, decline, cancel          |
| Conversations (4) | GET conversations; GET conversations/:conversationId; POST conversations/:conversationId/hide, unhide |
| Messages (5)      | GET/POST conversations/:conversationId/messages; GET/PATCH/DELETE .../messages/:messageId             |
| Reactions (3)     | GET/PUT/DELETE .../messages/:messageId/reactions                                                      |
| Read state (2)    | GET/POST conversations/:conversationId/read                                                           |
| Reports (1)       | POST .../messages/:messageId/reports                                                                  |
| Blocks (3)        | GET/POST blocks; DELETE blocks/:userId                                                                |

Replies use replyToMessageId. Acceptance creates the conversation; no standalone create/open/reopen bypass exists. Reports are message-scoped rather than a broad conversation evidence route. Block routes are DM-scoped rather than the older draft's generic user-block proposal. Inbox hiding is per-user POST controls, not global conversation deletion. These route choices implement v3.5; earlier communications route lists were drafts.

Socket endpoint remains `/api/v1/chat/socket.io`. [events.v1.json](events.v1.json) defines ten client events with required/optional fields and response DTOs, plus `dm.event.v1`, `dm.request.v1`, `dm.access.revoked.v1`. Events are minimal invalidations/status, never private message bodies or report reasons. Hide/read events are actor-only. Strict socket mutation parity is tested end-to-end against REST.

## Actual executed checks

| Check                                       | Result                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Prisma format / validate / generate         | Passed, installed Prisma 7.10.1 preserved                                                                        |
| Fresh disposable migrate deploy             | Nine migrations applied                                                                                          |
| Legacy eight-to-nine upgrade                | Passed with pre-existing synthetic legacy DM records; no fabricated consent or lost records                      |
| Disposable migrate status / supported drift | Up to date / no difference                                                                                       |
| Repeated disposable deploy                  | No pending migrations                                                                                            |
| Configured development migrate status       | Executed: eight completed, matching original checksums; **migration nine pending intentionally**                 |
| Foundation/customer/management unit tests   | 19 passed                                                                                                        |
| Contract reconciliation tests               | 19 passed, extended to eight domains and 124 business routes                                                     |
| Real PostgreSQL adapter/connection          | 1 passed                                                                                                         |
| Existing domain PostgreSQL integrity        | 25 passed                                                                                                        |
| Customer HTTP                               | 19 passed                                                                                                        |
| Management HTTP                             | 18 passed                                                                                                        |
| Workspace HTTP                              | 22 passed                                                                                                        |
| Plans/tasks HTTP                            | 28 passed                                                                                                        |
| Assistance HTTP/process                     | 24 passed                                                                                                        |
| Notifications/outbox HTTP/process           | 20 passed                                                                                                        |
| Workspace chat PostgreSQL/HTTP/websocket    | 29 passed                                                                                                        |
| New private DM PostgreSQL/HTTP/websocket    | 30 passed                                                                                                        |
| **Combined automated tests**                | **254 passed: all prior 224 plus 30 new; no skipped tests in the executed runs**                                 |
| Build / TypeScript / ESLint                 | Passed                                                                                                           |
| Repository format check                     | Passed; original approved handoff formatting preserved by explicit ignore entries                                |
| OpenAPI generation / validation / drift     | Passed; initialized Nest/Express registrations reconciled to 124 business + two liveness operations              |
| Socket catalog/conformance                  | Passed on actual received two-instance replay events; valid mutation protocol parity and strict rejection tested |
| Full dependency audit                       | Zero reported vulnerabilities; no dependency upgrade/downgrade required                                          |
| Git diff / new-file whitespace              | Passed                                                                                                           |

`npm run socket:validate` checks the exact DM handler/emitted-event name inventory against the versioned catalog; real integration tests check received payloads and caller-only read-state privacy. `npm run test:all` isolates each suite and its migration fixtures. `npm run test:dm` runs the real focused suite on an operation-owned disposable PostgreSQL database. Test timestamp fixtures temporarily bypass only the creation-time guard inside disposable synthetic transactions, restore it, and separately test deployed guards. No target/production guard was disabled. Test app/worker processes and two local Nest HTTP servers are actual executions, not mocked messaging gateways.

The existing tests retain their cases and assertions; only route/schema count expectations and domain reconciliation expand for the new API. Migration/schema/role behaviors from prior tickets are preserved. All original migration files remain unchanged. No configured database was migrated/reset/restored and no production infrastructure or external provider was changed.

## Security findings and resolved issues

- A nonmember contact originally received a different conflict status: DM context failures now consistently return safe 404, and recipient selection precedes pair identity lookup through a permitted member projection.
- Both parties' user rows and canonical pair state are locked/rechecked for content and delayed emission. Blocking cannot race into post-block access; unblock cannot clear closure. Mutable block identity is rejected by SQL.
- Consent is never inferred from crossing requests, old memberships or legacy rows. Terminal decisions and proof bindings are immutable. Legacy NULL proof records remain quarantined; reconciliation needs a new approved workflow.
- Private responses use no-store and strict safe projections. Events/report intake do not disclose message bodies, report reasons, private emails/profile/storage/auth material or who blocked whom. No staff evidence endpoint exists without approved roles/purpose controls.
- Message reports retain message ID/version/status in restricted audit alongside retained originals/revisions, without copying content into generic telemetry/notifications. No physical purge or retention duration is invented.

## Remaining blockers, risks and release gates

1. **Configured development rollout:** migration nine is pending. Reuse the approved fresh inspection/private-backup/actual-restore/rehearsal/conditional-deploy procedure before DM use there. The prompt's migration-eight pending reference is historical: eight was already verified by the separately authorized operation and remains checksum-matched.
2. **First-contact budget:** no DM-only request budget was approved; requests fail 503 until an explicit approved DM_REQUESTS_PER_HOUR value is configured. Tests used synthetic 10/hour. No implicit expiry/repeat cooldown/renewed-consent policy was selected.
3. **Consent reopening/withdrawal/repeat:** closed/blocked conversations and DECLINED/CANCELLED pair requests cannot be silently reopened/replaced. Define eligible consent-respecting workflows before enabling those branches.
4. **Moderation:** report intake is implemented. Exact staff case roles, purpose/custody/access, appeals, resolution/disclosure and evidence retention remain unapproved, so case-read/override routes do not ship. Exceptional post-block/inactive-peer report intake also remains fail-closed pending policy clarification. This is the expressly permitted gated branch in the prompt, not full operational moderation readiness.
5. **Retention/privacy:** exact erasure/retention/DSAR/legal-hold/backup-disposal processes, private revision custody and legacy-consent reconciliation remain gates. No E2EE or irreversible deletion claim is made.
6. **Notifications:** own request/conversation inboxes and safe realtime work; generic message-notification recipients/mention/mute defaults and external email/push policy/providers are not approved. No external delivery is claimed.
7. **Deployment:** runtime privilege separation, managed secrets/rotation, TLS/proxy/connection abuse defenses, monitoring, load/storage/receipt-retention planning, production migration/recovery and cross-repository client E2E remain open. Two independent Nest apps/HTTP servers/pools were tested in one local process, not separate deployed hosts. Per-account/pair locks and PostgreSQL polling have functional evidence, not production capacity/failover certification. Physical cache/frame revocation is not instantaneous; authorization is rechecked at operations/emissions and healthy subscription cleanup polls at 500 ms.

Recommend reviewing these results before CU-BE-012 secure files. That ticket still needs approved private storage/scanner/type/size/quota/retention contracts and a controlled migration rollout if required. **No CU-BE-012, voice/video or frontend implementation was begun.**
