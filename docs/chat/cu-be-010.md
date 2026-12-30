# CU-BE-010 — Workspace chat implementation

Policy: approved v3.4, 2026-10-25. Canonical implementation contracts are `../contracts/circleup-api-v0.10.0.json`, `../contracts/chat.openapi.json` and `events.v1.json`. The older v0.9.0 filename is a compatibility alias generated from the current document; its `info.version` is authoritative. Consumers must review the invitation onboarding change below.

## Implemented scope and rules

| Rule | Implementation |
| --- | --- |
| CU-CHAT-HIST-001/002 | Lazily provisioned single room per GROUP/BUSINESS; GROUP FULL_AVAILABLE, BUSINESS FROM_JOIN. OWNER-only versioned changes create immutable prospective epochs. No historical-disclosure exception. Durable policy notifications disclose changes to current members. |
| CU-CHAT-MEMBER-001 | Database-maintained admission periods. Current period controls FROM_JOIN; rejoin never reactivates previous FROM_JOIN entitlement. Existing FULL_AVAILABLE epochs remain available. Removal, suspension and revoked sessions fail authorization. |
| CU-CHAT-EDIT-001 | Own ACTIVE text, visible history, active workspace, database clock strictly before creation + 15 minutes; SQL also checks the deadline at update. Version precondition; no-op edits do not create revisions/audits. Previous/new text stays in restricted append-only revisions. |
| CU-CHAT-DELETE-001 | Own history-visible messages, active workspace, version precondition. Original retained; normal responses return `Message deleted`. No physical erasure endpoint. |
| CU-CHAT-MOD-001 | Report-scoped OWNER/ADMIN evidence, hide/unhide/close. Minimum context is the reported message only, with no surrounding history. Evidence access/decisions/denials audited. Author-deleted originals are not returned by this API. No staff browsing. |
| CU-CHAT-INVITE-001 | Preview returns policy, version and plain-language scope; server records recipient review. Acceptance locks workspace and verifies review against current version. After any change, explicit matching `historyPolicyVersion` is required too. |
| CU-CHAT-LIFE-001 | Archived rooms readable, ordinary content mutations denied; read position is metadata and remains writable. Deleted rooms inaccessible. Restoring workspace preserves epochs/admissions. |
| CU-CHAT-LIMIT-001 | NFC + CRLF-to-LF plain text, 4000 Unicode code points; whitespace-only, malformed Unicode and control characters rejected. Account-wide rolling PostgreSQL limits: 30 sends/60 seconds, 10 new reports/hour. Duplicate active reports are idempotent. Listing 30 default, 100 maximum. Five authenticated connections per account across nodes. |
| CU-CHAT-SEC-001 | One history query evaluator for REST, websocket mutations/recovery and delayed event delivery. Scoped replies and invisible cursor targets rejected. Unread aggregation excludes invisible/redacted content; reply identifiers outside entitlement are nulled. No search/file/DM path is exposed. |

Each message's originating epoch determines eligibility: FULL_AVAILABLE has no admission cutoff; FROM_JOIN requires creation at/after the current admission; RECENT_30_DAYS requires creation within the rolling preceding 30 days. RECENT does not replace restrictions of another epoch. Narrowing and broadening apply prospectively, so a later narrow epoch does not revoke an earlier FULL_AVAILABLE epoch. Deletion/moderation always controls content projection. Normal views distinguish `Message hidden` from author deletion.

## REST and compatibility

Sixteen chat operations under `/api/v1/workspaces/{workspaceId}/chat`: room context; policy GET/PATCH; messages GET/POST; message GET/PATCH/DELETE; reactions GET/PUT/DELETE; read GET/POST; message report POST; report evidence GET and decision POST. Reply creation uses `replyToMessageId`. Every route requires a verified active customer session and current workspace membership; changing policy additionally requires OWNER, moderation OWNER/ADMIN.

Messages are ordered ascending by `(createdAt,id)`; an opaque UUID cursor identifies a visible message, resolved server-side in the same authorization scope. The page's next cursor is the last returned item, never a hidden row. Edits/deletes/moderation use `version`. Send retries use sender + clientMessageId; a conflicting payload/context returns 409, never another workspace's message.

Invitation paths and token format remain unchanged. **Onboarding prerequisite:** clients must inspect the invitation before accepting. Initial unchanged policy still supports token-only acceptance after a recorded preview. After a policy change, send the newly displayed `historyPolicyVersion`; stale/missing review or acknowledgment returns 409 without consumption. Direct accept without any preview now returns 409. This intentional compatibility requirement enforces v3.4; existing tests retain their assertions with the required preview setup and expanded preview field allowlist.

The body contract documents normalization rather than pretending raw JSON-schema length can express post-NFC length. A raw 16000-code-point DTO bound protects parsing; the service enforces the approved 4000 after normalization. Content is plain text, never trusted HTML. Reactions support validated Unicode pictographic/ZWJ/modifier, flag and keycap sequences fitting the existing 32-code-point column. Abuse budgets of 120 reaction changes/minute/account and 120 socket control operations/minute/account are engineering protections, not a global emoji-count cap. Existing non-chat rate policy is unchanged. Account limits do not use client IP headers.

## Realtime and delivery

Socket.IO 4.8.4 attaches to the existing HTTP server at `/api/v1/chat/socket.io`, websocket transport only. No HTTP adapter or timers are started in CLI workers/document generation. Auth is handshake `auth.token`, never a query-string bearer. The 128 KiB packet bound accommodates escaped JSON for approved Unicode text; DTO/service limits remain authoritative. Origin is checked against configured exact origins; non-browser clients can omit Origin but still require customer auth. Staff tokens fail customer verification.

PostgreSQL advisory locks serialize per-account connection admission. Five live leases maximum; leases last 15 seconds and must remain valid to authorize each control operation or delivery. Polling renews leases and verifies the live JWT/session. An expired lease cannot be resurrected. Disconnect deletes its lease/receipts; failed-node leases expire conservatively. A database outage fails closed. Two independent Nest HTTP instances/pools in one local test process are tested against the same coordinator; this is not separate-host/failover evidence. Delivery holds a shared lease-row lock against slot reclamation and checks expiry before each emitted event.

Committed transactional outbox rows drive each node's local sockets; no `io.to(room)` content broadcast or Redis provider is assumed. Per-connection receipts avoid commit-order gaps from UUID/timestamp high-water marks. Clients acknowledge `chat.event.v1` and deduplicate event IDs; unacknowledged events retry. Reconnect supplies a previously authorized `eventCursor`; server replays from its timestamp with a 30-second overlap (transactions are bounded at 15 seconds), at most 100 rows per poll. REST/message cursor recovery is independently bounded at 100. Events only invalidate authorized message IDs/versions; clients fetch current safe projections. Durable replay does not depend on generic email-worker completion state. Hidden/report/evidence events never reveal private bodies or case details.

Authorization revokes immediately for every operation/emission. Healthy-node transport subscription cleanup is polled every 500 ms; network delivery/forced device cache deletion cannot be instantaneous guarantees. Clients must clear caches on revocation/disconnect and revalidate RECENT history against server responses. An archived workspace permits REST recovery reads but no live subscription. Websocket ACKs are `{ok,data}` or safe `{ok:false,code}`; server never includes internal errors/content.

This is a PostgreSQL coordination/polling strategy, not a claim of benchmarked production capacity. Cost grows with active sockets/rooms and replay backlog; workspace transactions currently serialize via the established workspace lock. Production proxy timeouts, TLS, connection abuse protection, observability, capacity/load testing, failover drills and any future adapter/broker rollout remain gates. Websocket-only transport avoids dependence on a polling-session sticky-routing setup.

## Notifications and privacy

Outbox/audit records contain safe identifiers and action metadata, never copied message bodies. Policy changes use the existing mandatory AUTHORIZATION category and persistent plain-language in-app disclosure. Ordinary message activity uses authorized realtime invalidations and unread state rather than new inbox records; recipient/mention/mute and external email/push policy are not silently invented. All CHAT external-email jobs are suppressed at dispatch; delayed realtime invalidations recheck current identity/membership/history. This deliberate exclusion is safe until external chat notification policy is approved.

Restricted revision text, report reason and moderation audit reason may contain arbitrary PII; they must not enter operational logs. No ordinary revision browsing endpoint exists. Author deletion retains the original; retention, appeals, holds and erasure are separate approvals, not indefinite-retention promises. See generated field register and migration notes.

## References and remaining gates

The [Socket.IO delivery documentation](https://socket.io/docs/v4/delivery-guarantees/) explains why durable replay/acknowledgment is implemented above the transport. Implementation uses the [server API](https://socket.io/docs/v4/server-api/).

DMs/files remain approved later milestones; calling remains v1.1. No frontend is implemented. Exact retention/erasure schedules, evidence appeals/access procedures, backup disposal/legal holds, private revision custody, runtime privilege separation, secret rotation, deployed proxy/scaling/monitoring, cross-repository E2E and production migration/recovery remain open. See the exit-gate register and CU-BE-010 completion report for executed evidence rather than inferring release approval from this design.
