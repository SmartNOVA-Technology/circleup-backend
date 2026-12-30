# CU-BE-011 — Private DMs, v3.5

Authority: [approved policy](../governance/CU-BE-011-DM-POLICY-v3.5.md), namespace CU-DM-001–008. Workspace CU-CHAT/v3.4 and all task/auth/privacy rules remain unchanged. No files, calls, global directory or frontend is implemented.

## Consent and state mapping

Policy REQUESTED maps to existing `DirectMessageRequest.status=PENDING`. Creation takes a recipient ID selected through existing authorized workspace-member projections and the active shared workspace ID. Both customers must be distinct, active, verified and non-deleted, both memberships ACTIVE, and the GROUP/BUSINESS workspace ACTIVE. Errors do not distinguish absent/ineligible/non-member/blocked recipients. Requests contain no introductory message text or pre-consent conversation contents.

Only the recipient accepts/declines; sender can cancel PENDING. Acceptance rechecks the original context and atomically records ACCEPTED plus creates exactly two canonical participants and one conversation linked by `consentRequestId`. Opposite crossing requests never imply consent. Pair uniqueness plus ordered user locks and a shared pair advisory lock serialize concurrent creation/decisions. Repeated unchanged requests/decisions return existing receipts without duplicate audit. Terminal conflicting decisions fail 409; no cooldown/expiry/re-consent policy is invented. Changing a request's original workspace context is not supported.

Accepted messaging depends on the two customer accounts, live acting session, accepted consent, participant bindings and absence of blocks/closure. It no longer depends on workspace membership/lifecycle. Both participants may leave and the original workspace may archive/delete without transferring any DM rights to workspace administrators. An offline recipient need not have a live session for a message to be stored; actual recipient delivery validates that recipient's live session/account again.

## Blocking and personal inbox controls

Blocks are private directed `UserBlock` records. Blocking may target a known request/conversation peer or an eligible customer in an explicitly supplied authorized workspace. It stops content APIs, requests, subscriptions, replay and delayed events in both directions; public failures are generic 404s. The actor can list only their own block targets. Repeated block/unblock operations are idempotent. Unblocking an unknown/already-unblocked target returns the same empty success without disclosing account existence.

A database trigger cancels a managed pending request and permanently marks an accepted conversation `closedAt` for this MVP workflow. Block audit includes affected closure/cancellation identifiers and outcome, without content. Unblocking removes only the actor's directed block. It never clears closure or creates replacement consent. Reopening, repeat requests after DECLINED/CANCELLED and detailed withdrawal mechanics fail closed pending approval. Pre-contact blocking with no request/thread may be followed only by the ordinary explicit first-contact request/consent flow after unblocking.

Hide/unhide is explicit per-participant `hiddenAt`, never the other participant's state. Hiding is sticky across new messages, does not erase history, and does not revoke that participant's access to an otherwise eligible thread. `view=hidden` exposes only the caller's eligible hidden inbox entries. Personal hide/unhide and own-block cleanup remain available as personal controls even when a peer is unavailable; they do not expose message content or reopen a thread. Normal blocked/closed content/report paths fail closed. Reporting after blocking/inactive-peer restrictions needs a separately approved intake exception; this ticket does not invent one.

## Messages, limits and privacy

Plain text uses the same 4000-code-point NFC/CRLF-to-LF validation as workspace chat. No attachments-only path is exposed. Lists are ascending `(createdAt,id)`, default 30/max 100; cursors must belong to the authorized conversation. Replies/reactions/read targets are exact-conversation scoped. Author edits use database time, optimistic versions and immutable previous/new revision evidence, strictly before creation + 15 minutes. Unchanged edits do not duplicate audit; send retries retain original payload identity after edits. Author soft deletion returns `Message deleted` and retains evidence. No hard purge endpoint exists.

Unread counts include ACTIVE incoming messages only, not the caller's sends or deleted content. Read positions are per participant and monotonic. Read/hide realtime invalidations are caller-only; there is no new per-person read-receipt disclosure. Message responses expose stable sender identifiers without auth/email/legal-profile/storage internals. All DM HTTP responses use no-store; logs and safe errors contain no body, report reason or block direction.

Compatible existing account-wide budgets are reused across workspace chat and DMs: SEND 30/rolling 60 seconds, REPORT 10/hour, reaction abuse protection 120/minute, socket controls 120/minute and five authenticated sockets. These are shared counters, not duplicated per-domain allowances. No arbitrary emoji-count cap is introduced.

**CU-DM-009 v3.6 supersedes the earlier budget gate:** first-contact creation is fixed at ten requests per rolling 60 minutes per sender. DM_REQUESTS_PER_HOUR=10 is explicit in example/development configuration; absence uses the approved ten and other values fail validation. PostgreSQL atomically shares the budget across instances; invalid/rejected requests do not debit. Accepted conversation messages keep their separate send protections. No TTL, repeat cooldown or notification default is selected.

## Reporting and events

Participants can submit a live, idempotent report referencing an eligible message. The restricted report stores the reason; audit binds report ID/message ID/version/status. No reason/body is copied into generic outbox or notification payloads. Staff moderation roles/purpose/custody procedures remain unapproved, so **no staff evidence-read/case-browse/override endpoint** exists. Workspace moderators cannot read DM report evidence. This is the prompt's approved fail-closed report-intake branch, not completed operational case management.

All decisions, message changes, reports and personal controls are transactional with customer audit and safe-ID outbox publication. Generic outbox workers recognize these kinds. DM request inbox and conversation/read-state APIs plus authenticated realtime serve approved in-app workflows. No new generic notification inbox recipient/mention/mute policy is inferred. Email/push remain off; even a future queued DM email is suppressed by the worker's DM dispatch guard. Full external delivery is not claimed.

## Realtime and coordination

DM handling is hosted by the existing ChatModule/Socket.IO gateway with separate DmService/DmRealtime classes, sharing the existing customer-authenticated connection at `/api/v1/chat/socket.io`. There is no second server or second allowance of five sockets. See [exact event catalog](events.v1.json). The same shared PostgreSQL leases and acknowledgments/receipts fence delivery and cleanup across instances.

Accepted-thread subscription/replay checks both customer accounts, acting session, consent, participant bindings and blocks under ordered user/pair locks. Delayed dispatch repeats those checks and fences lease reclamation. Committed outbox rows emit minimal invalidations; clients fetch current authorized projections. Request-status streams include only own eligible requests and never pre-consent message content. Events require ACK/deduplication; reconnect supplies an authorized event cursor with a 30-second transaction-overlap window, and current pages/events are bounded at 100. Report events are not broadcast, and hide/read events are actor-only.

Authorization is checked at operation/emission; healthy-node subscription cleanup polls every 500 ms. Network frames already sent and physical device-cache deletion cannot be instant guarantees. Clients must evict content on revocation/disconnect. Tests run two independent Nest apps/HTTP servers/pools in one local process; separate-host capacity, proxy behavior, network partition/failover and deployed monitoring remain production gates. PostgreSQL polling, per-pair user serialization, receipt growth and request-feed scans need load/retention planning before release.

## Contracts and release boundary

Current canonical REST contract: `../contracts/circleup-api-v0.12.0.json`, 135 business + two liveness operations, including 24 DM operations. Older v0.9.0/v0.10.0 filenames remain documented generated aliases to current content; info.version is authoritative. URL prefix stays /api/v1. Existing workspace/chat operations and v3.4 invitation requirements remain unchanged. See [migration](migration.md), [traceability](traceability.md), [permissions](roles.md) and [completion](cu-be-011-completion.md).

Do not launch with real data until request-budget policy, consent reopening/repeat/withdrawal, evidence roles/appeals/custody/retention, erasure/legal holds/backup disposal, runtime privileges/secrets, operational scaling/proxy/monitoring and consumer E2E gates are approved. File transport remains CU-BE-012; voice/video v1.1.
