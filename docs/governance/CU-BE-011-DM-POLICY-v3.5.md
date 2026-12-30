# CircleUp — CU-BE-011 Private Direct Messaging Policy v3.5

**Status:** APPROVED — business-rule policy, 2026-10-25  
**Scope:** MVP 1.0, customer-to-customer private direct messaging  
**Authority:** Latest explicit owner approvals; preserve governance/LOCKED-RULES.md, workspace chat policy v3.4 and v3.2 communications scope.  
**Out of scope:** Voice/video calls (v1.1), chat file attachments (separate ticket), broad user directory, unrestricted internal-staff access.

## Identifier governance

This document uses the unique `CU-DM-001` through `CU-DM-008` namespace, never `BR-CHAT-001` or `BR-CHAT-002`. Prior chat identifiers remain mapped only in their existing documents; no earlier rule is overwritten. In case of conflict for the **DM** domain, this approved v3.5 policy controls. Workspace chat remains governed by `CU-BE-010-CHAT-POLICY-v3.4.md`. Cross-feature behavior still inherits locked customer security, PII, deletion, audit, reporting and account-state rules.

## Locked decisions

### CU-DM-001 — Eligible first contact
- A customer may initiate a **first-time DM request** only to another eligible active, verified customer with whom they share an **active workspace and current active membership**, subject to blocks and account restrictions.
- Creating a request does **not** grant permission to send normal DM messages or subscribe to a conversation.
- Recipient must explicitly accept the first-contact request before ordinary messaging begins; may decline.
- Do not invent public global directory/search, cross-tenant identity lookup, phone discovery, contact imports or unrestricted recipient lookup. Recipient selection must use only authorized, minimal workspace-member projections.

### CU-DM-002 — Continuation after workspace departure
- An already **accepted DM** may continue after the two people cease to share an active workspace, unless either party blocks the other or account restrictions prohibit messaging.
- A **new** request still requires a currently eligible shared-workspace context under CU-DM-001.
- Losing workspace membership does not itself delete either participant's DM history or grant workspace administrators any DM privileges.
- Do not infer that a declined, cancelled or never-accepted request becomes eligible merely because users once shared a workspace.

### CU-DM-003 — Blocking and reopening
- Either participant can block the other; blocking must immediately prevent new DM requests, messages, realtime subscriptions/delivery and other interaction paths covered by the DM service.
- Unblocking does **not** automatically reactivate a closed/blocked conversation. Any resumption mechanism requires explicit eligible, consent-respecting action and must not bypass first-contact rules.
- Block state is private: public API responses must not reveal unnecessary information about who blocked whom.

### CU-DM-004 — Privacy and history
- Private DM messages are visible only to their eligible conversation participants, subject to account/lifecycle controls and legal/privacy exceptions that have separate approval.
- A workspace OWNER or ADMIN does **not** obtain DM access through workspace membership or ownership.
- Platform staff do not gain automatic private-message browsing, even SUPER_ADMIN; purpose-bound reported evidence is controlled under CU-DM-006.
- Participant conversation hiding is per-user and must not hide/delete the history for the other participant.

### CU-DM-005 — Author editing, soft deletion and inbox hiding
- Authors may edit their own DM message **within 15 minutes** of creation, while eligible. Changes must use optimistic versions, immutable/auditable revision evidence and consistent realtime projections.
- Authors may soft-delete their own messages, subject to current account access and lifecycle restrictions. Normal views show a tombstone (e.g. **Message deleted**) rather than privately retained text.
- Either participant may hide a conversation from **their own inbox**; hiding has no effect on the other participant and is not global hard deletion.
- DM deletion does not override legal holds, evidence handling or separate erasure requirements.

### CU-DM-006 — Reporting and moderation
- Participants can report unwanted/abusive DM messages.
- Only specifically authorized internal moderation personnel can access **narrowly scoped, case-linked reported evidence**, with recorded purpose, identity, action, timestamp and auditable access.
- No unrestricted staff or workspace-admin DM browsing. Reports must not expose adjacent conversation history by default.
- Report resolution, appeals, custody, legal disclosures and evidence retention remain release gates until approved; implement safe minimal report intake and access control, not invented broad case-management powers.

### CU-DM-007 — Data retention and erasure
- DM history retention, customer erasure, backups, appeals evidence, legal holds and deletion windows follow the platform privacy framework **only once durations/procedures receive formal sign-off**.
- Do not invent a permanent-retention commitment or automatic TTL, and do not present soft deletion as irreversible erasure.
- Payloads, logs, events, notifications and previews must follow PII minimization, consent and recipient checks.

### CU-DM-008 — Tenant, session and realtime enforcement
- Every REST operation, realtime subscription, reconnection, event replay, queued delivery and delayed notification must enforce live customer identity/session/account state, participant status, block state and message visibility.
- Customer tokens only; management tokens and workspace role alone never authorize DM resources.
- Exactly two **distinct** canonical participants per DM, stable unordered-pair uniqueness and race-safe consent/creation. All state changes audited and transactional.
- Preserve the safe API error shape, strict DTO and response allowlists, bounded pagination and socket limits already approved for chat when they are applicable and compatible; mark any DM-only operational limits requiring choice as a configuration/policy gate, not a silent blanket rule.

## State outline (implementation interpretation, not new product permissions)

`REQUESTED → ACCEPTED | DECLINED | CANCELLED` where eligible; blocking is an independently enforced relation and may render an accepted thread non-interactive. Unblocking never auto-reopens. Use existing Prisma model names/enum values when they differ; document mappings rather than blindly adding duplicates. Validate archived customer statuses and soft-deletion separately.

## Explicitly unresolved; track in BACKEND-EXIT-GATES.md

1. DM request expiration, repeat request cooldown and detailed consent/withdrawal mechanics beyond the locked first-contact/blocked/reopen principles.
2. Exact moderation case roles, appeals, evidence retention, formal disclosures and exceptional access.
3. DM content retention period, hard erasure, backups, legal holds and DSAR processes.
4. DM-specific send/reaction/report rate limits if existing global chat limits do not fit; capacity and realtime scaling evidence.
5. Notification recipient/preview/delivery defaults and actual external provider configuration.
6. Chat file attachments and malware scanning stay in separate approved CU-BE-012 scope.

Implementation may safely **fail closed** on an unresolved workflow and record a blocker. Do not grant broader permissions to make a test pass.
