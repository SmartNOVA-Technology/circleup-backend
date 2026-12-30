# CircleUp — CU-BE-010 Locked Workspace Chat Policy v3.4

Status: APPROVED by product owner, 2026-10-25. Applies only to GROUP/BUSINESS workspace chat in MVP 1.0. Does not govern direct messages or chat attachments (separate approved scope / later tickets). Supersedes conflicting chat policy statements in v3.3 and older drafts only to the extent noted; preserves all other locked product rules.

## Stable IDs and collision resolution
This policy uses new stable, namespace-prefixed rule IDs to avoid the earlier `BR-CHAT-001`/`BR-CHAT-002` collisions across documents. Do **not** reuse these legacy IDs for any new rules or silently renumber historical files. Maintain the following traceability:

| New canonical rule | Earlier references / topic | Disposition |
| --- | --- | --- |
| CU-CHAT-HIST-001 | v3.3 BR-CHAT-001, history visibility | Refined; this is authoritative |
| CU-CHAT-HIST-002 | v3.3 BR-CHAT-001, policy changes | Clarified non-retroactivity |
| CU-CHAT-MEMBER-001 | v3.3 BR-CHAT-001, joining/rejoining | Newly finalized |
| CU-CHAT-EDIT-001 | v3.3 BR-CHAT-002, edit | Preserved and clarified |
| CU-CHAT-DELETE-001 | v3.3 BR-CHAT-002, delete | Preserved and clarified |
| CU-CHAT-MOD-001 | v3.3 BR-CHAT-003, moderation | Clarified report-scoped evidence |
| CU-CHAT-INVITE-001 | v3.3 BR-CHAT-001, invitation disclosure | Newly finalized |
| CU-CHAT-LIFE-001 | v3.3 BR-CHAT-004, archive/deletion | Preserved |
| CU-CHAT-LIMIT-001 | Earlier suggested limits, not locked | Newly approved |
| CU-CHAT-SEC-001 | v3.3 API/security requirements | Newly finalized |

Earlier general chat-room, message, and attachment approvals **remain in force**. Explicitly document conflicts by file/version rather than replacing unrelated historical rules.

## CU-CHAT-HIST-001 — History access defaults
- GROUP workspaces default to `FULL_AVAILABLE` so new active members can catch up.
- BUSINESS workspaces default to `FROM_JOIN` so new active members cannot automatically read earlier messages.
- Only the active workspace OWNER may configure `FULL_AVAILABLE`, `FROM_JOIN`, or `RECENT_30_DAYS`.
- RECENT_30_DAYS means messages within the preceding rolling 30-day interval **and** otherwise permitted by applicable membership/policy-epoch rules. It is not a bypass for formerly restricted messages.
- All policies apply to available, non-redacted records only and remain subordinate to deletion, moderation, privacy and legal restrictions.

## CU-CHAT-HIST-002 — History policy changes
- Persist immutable policy epochs/effective timestamps; never compute all historical access solely from a mutable workspace setting.
- Broadening access (e.g., FROM_JOIN → FULL_AVAILABLE) has **no retroactive disclosure effect** on messages sent before the change. Those messages keep their previously established eligibility constraints. No exceptional historical-disclosure feature is available in MVP 1.0.
- Narrowing access applies to **messages posted from the effective change onward**. Do not silently revoke previously granted historical access; this is not a promise that previously deleted/redacted content remains accessible.
- For members newly admitted after a change, compute eligibility from applicable message policy epochs and the user's **current active membership admission**; never retroactively relax old epochs for newcomers.
- Owner-only changes are atomic, audited and accompanied by a plain-language disclosure to current members. Existing permissions do not let OWNER change another workspace's policy.
- Explicit protective restrictions under moderation, account suspension, law or privacy policy may override ordinary epoch visibility.

## CU-CHAT-MEMBER-001 — Joining, rejoining, and exit
- New members' `FROM_JOIN` visibility begins at the admission time of their **current active membership period**.
- Rejoining starts a **new membership period** and never implicitly restores access to earlier-period messages that require FROM_JOIN eligibility. It does not erase otherwise permitted FULL_AVAILABLE history; visibility is evaluated per message epoch and current admission.
- Retain prior membership periods as historical access evidence; updating joinedAt must not rewrite authorization history.
- Leaving, removal, suspension or lost eligibility immediately denies workspace chat read, write, websocket subscription, replay and attachment access. Cached frontend views must be invalidated where technically feasible.

## CU-CHAT-EDIT-001 — Editing
- Authors may edit their own **non-deleted text** messages within 15 minutes of original creation based on database/server time, only while actively entitled to read those messages and while the workspace is active.
- Preserve auditable previous/new revision evidence subject to approved retention; do not expose edited-away content in normal responses.
- Use optimistic message version checks to prevent concurrent overwrite. No-op edits do not create duplicate audit records.
- An edit must not change author, workspace/conversation context, original creation time, message type, or historical visibility epoch.

## CU-CHAT-DELETE-001 — Author deletion
- Active authors may soft-delete their own messages while they have current active membership **and are entitled to view that message under the history evaluator**; no bypass for messages from an inaccessible historical epoch.
- Normal views replace body with `Message deleted`. No normal message author can permanently erase data or evade legal holds.
- Soft deletion in archived/deleted workspaces is disallowed through ordinary user operations; compliance/legal processes are separate.

## CU-CHAT-MOD-001 — Moderation of reports
- Active workspace OWNER/ADMIN may review **reported messages in their own workspace** and hide/unhide reported content if authorized, with audit trails for evidence access, decision, reversal, actor, time, target, reason and outcome.
- Reviewers may see the reported message and the **minimum necessary bounded context** for the report even if that exact evidence is outside their ordinary history entitlement; access is case-scoped, purpose-bound and auditable. Do not expose unrestricted history search or private DMs through moderation.
- Moderators cannot rewrite a user's message or view other workspaces' content. Unreporting or reversing a hide requires an auditable action. UI must distinguish author deletion from moderation hiding.
- Evidence access, formal appeal procedures, evidence-retention window, and legal hold/erasure specifics remain production-policy release gates; do not infer broad staff privileges.

## CU-CHAT-INVITE-001 — Policy disclosure
- Show the currently effective history policy and understandable history scope in invitation preview **and** before acceptance.
- If the policy has changed between preview and acceptance, invalidate the prior acknowledgment and require recipient review/acknowledgment of the new policy. Validate this atomically on acceptance using the current policy version, not client assertion alone.
- Invitation acceptances cannot grant plan/workspace or history access beyond existing workspace invitation and membership rules.

## CU-CHAT-LIFE-001 — Workspace lifecycle and retention
- Active workspaces permit authorized reads/writes; ARCHIVED workspace chat is read-only for otherwise eligible members. Deleted workspaces are inaccessible in normal chat APIs.
- On lifecycle changes revoke writes/subscriptions promptly, and revalidate membership/lifecycle/history on reads, websocket replay and delayed notification emission.
- Chat content persists subject to the separately approved data retention, backup, legal hold and erasure program; **no automatic physical purge timeline** is approved here.

## CU-CHAT-LIMIT-001 — Approved MVP chat limits
- Text message body: maximum **4,000 Unicode code points** after normalization and validation (not UTF-8 bytes or JavaScript UTF-16 code units); reject empty/whitespace-only text unless a separately approved attachment-only message path is used. Store explicit normalization/count policy in DTO contract and test emoji/supplementary-plane characters.
- Send message limit: **30 messages per rolling 60 seconds per customer account** (per workspace may impose stricter abuse limits only when documented); return safe 429 with Retry-After as appropriate.
- Reactions: max **one instance of the same emoji per user per message**; different supported emojis require validation and abuse control. Do not silently introduce an arbitrary global emoji count.
- Reports: **10 reports per rolling hour per customer account**; prevent duplicate live reports for the same actor/message according to schema/policy without hiding legitimate reports.
- Concurrent authenticated socket connections: maximum **5 per customer account**, with safe rejection and cleanup across instances.
- Message listing: default **30**, maximum **100** per page, using stable cursor pagination and history filtering.
- Chat attachments: separate secure-file ticket defines size, types, quotas, scanner and retention; do not implement unsafe uploads under these chat limits.
- All limits enforced on backend; frontends offer friendly error displays. Rate limiting must be coordinated across backend instances and cannot trust spoofed client IP headers.

## CU-CHAT-SEC-001 — REST and realtime authorization
- Use one shared, tested visibility evaluator for REST lists/detail, replies, reactions, read cursors/unread, search (if present), socket subscriptions/replay, delayed notifications and eventual authorized attachment downloads.
- Check verified active CUSTOMER identity and session, current workspace membership, lifecycle, message epoch, task/room context and deletion/moderation flags; owning a message or knowing its ID cannot bypass visibility.
- Use authenticated Socket.IO (implementation choice), authorize joining rooms, periodically and on sensitive events revoke subscriptions and re-check identity/session/membership at message delivery. Use durable message IDs/cursors, reconnect recovery, bounded backfill, versioned events and horizontal-scale adapter strategy as needed.
- Never rely on frontend-hidden buttons for security. No internal ManagementStaff role gains normal private workspace-chat access.
- Message replies/reactions cannot create cross-context references or leak restricted parent-message text. Read cursors must not advance over invisible messages or leak existence/counts of unseen messages.

## Required API/data/testing handoff
- Reconcile the existing Prisma models/SQL constraints with history epochs, membership admission periods, optimistic versions, revisions, report moderation, and invitation acknowledgment. Add reviewed versioned migration(s); preserve 7 existing migrations and all approved tenant/identity constraints.
- Implement only workspace room/messages/replies/reactions/read state/report moderation for CU-BE-010; no DMs or chat file transport in this ticket. Preserve v3.2 approval for those later tickets and v1.1 voice/video deferral.
- Produce OpenAPI plus an explicit versioned socket-event catalog, tests for REST/realtime parity, all membership/lifecycle/policy changes, rejoining, history non-retroactivity, 15-minute boundary, delete, reports, moderation privacy, limits, racing edits, tenant scope, and notification content safety.
- No new external provider assumed; notifications/outbox integration must use approved event categories and safe previews and must not leak chat text where visibility has changed.

## Still open for separate sign-off before real-user launch
Exact retention/erasure schedule; legal hold and backup disposal; report appeals and evidence retention; attachment/file safety and storage/scanning provider; DM-specific consent and blocking policies; deployed realtime scaling, proxies and monitoring; cross-repository E2E; external email/secret governance; production migration/recovery drills.
