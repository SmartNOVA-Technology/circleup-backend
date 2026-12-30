# CircleUp CU-BE-010 — Locked Workspace Chat Policy

Version: v3.3 policy amendment
Status: Approved by product owner (2026-10-25)
Scope: Workspace chat for GROUP and BUSINESS workspaces; not direct messages

## Precedence clarification
The earlier generic proposal "new members see messages sent after they joined" is superseded for GROUP workspaces by the subsequently approved differentiated default: GROUP = full available history; BUSINESS = from joining date. The owner may select another supported visibility policy. This preserves the user's express desire for newcomers to catch up. Do not implement one global default.

## BR-CHAT-001 — History visibility
- GROUP default: new active members may read the full *available* workspace chat history, including messages before joining.
- BUSINESS default: new active members may read only messages from the effective membership joining timestamp onward.
- OWNER may configure `FULL_AVAILABLE`, `FROM_JOIN`, or `RECENT_30_DAYS`, for GROUP/BUSINESS workspaces. `RECENT_30_DAYS` means the intersection of available history and messages within the previous 30 days, subject to any non-retroactivity restriction.
- Reveal the current history policy before invitation acceptance. All access is server-enforced for REST, sockets, search, reactions, replies and attachment metadata/downloads. A member who leaves/is removed loses workspace chat access immediately.
- To prevent surprise retrospective exposure, a policy change to broader access applies only to messages sent after the change, unless an explicit historical-disclosure decision and affected-member notification are implemented. Keep policy-change history/effective timestamps; effective visibility is computed per message and policy epoch, not a single mutable setting.
- Chat history is never available to non-members or internal platform staff by default. Deleted/redacted messages and legal/privacy restrictions take precedence over visibility settings.

## BR-CHAT-002 — Message editing and deletion
- Authors may edit their own active text messages for 15 minutes after creation, using the server/database clock. Keep an auditable edit record. Reply/context authorization applies.
- Authors may soft-delete their own messages at any time while entitled to access the workspace; normal views show `Message deleted` rather than original content. Soft deletion is not an immediate physical purge.
- Archived or deleted workspaces are read-only; no normal message edit/delete or new post until eligible restoration, except separately authorized compliance/moderation operations.
- The retained original, audit, backups, holds and eventual erasure follow approved privacy/retention policy; do not invent a blanket permanent retention rule.

## BR-CHAT-003 — Moderation
- Active workspace OWNER and ADMIN may moderate/restrict reported messages in their own workspace, with an audit trail (actor, action, timestamp, reason, target, outcome).
- Moderation should not grant access to private DMs or other workspaces. Internal staff may access private content only through a separately approved, purpose-bound, audited process; no general browsing endpoint.
- Define report evidence access, appeals and retention as release-policy gates; do not silently implement arbitrary staff powers.

## BR-CHAT-004 — Chat lifecycle and retention
- Available non-deleted messages remain accessible in ACTIVE workspaces according to history policy.
- ARCHIVED workspace chat is read-only; users with otherwise valid active memberships may see permitted history.
- Workspace deletion/archival, member departure and account restrictions must revoke new writes/subscriptions and apply membership/time visibility checks immediately.
- Actual erasure schedules, backups, legal holds, message retention duration and exceptions remain governed by the separate privacy/data-retention approval and must be settled before real-user launch.

## API, schema and test acceptance requirements
- Persist workspace history policy, change epochs/effective times and joining timestamps without silently backdating access.
- Permission-filter all message list/search/reply/reaction/read cursor and socket replay paths. No cursor may leap the user's permitted history.
- Use optimistic concurrency and actor-scoped authorization for edits/soft deletes and moderation.
- Test GROUP/BUSINESS defaults, changing policy narrower/broader without retroactive leaks, joining/rejoining, member removal, archived workspace, 15-minute edit boundary, deletions, moderation and cross-workspace isolation.
- Update versioned OpenAPI, Prisma migrations if needed, UI copy and the backend exit-gate register; ensure existing tests stay passing.

## Unresolved implementation/release details
Message length/rate limits, attachment safety and quotas, report appeals/evidence retention, data-erasure period and backup/hold procedures require explicit implementation/release signoff. The lock above authorizes chat scope and specified behavior, not production release without the privacy gates.
