# Workspace, membership and invitation behavior — CU-BE-005

The latest CU-BE-005 request and explicitly approved BR-MEMBER-001 govern this ticket. Customer authentication and workspace membership authorize these APIs; no management staff role grants customer workspace access. Personal workspaces are still provisioned only by verified account activation.

## Authorization and lifecycle

| Action                             | Allowed actor / state                                                                          |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| List own workspaces                | Verified ACTIVE customer; own ACTIVE membership; ACTIVE/ARCHIVED workspaces only               |
| Create                             | Verified ACTIVE customer; GROUP/BUSINESS only; creator and OWNER membership created atomically |
| Read workspace/member metadata     | Current ACTIVE member; ACTIVE/ARCHIVED workspace; no deleted ordinary reads                    |
| Edit name/description              | OWNER/ADMIN; ACTIVE workspace; personal owner may edit own metadata                            |
| Change roles                       | OWNER only; target non-owner; ADMIN/MEMBER only; ownership changes require transfer            |
| Remove                             | OWNER can remove non-owner; ADMIN can remove MEMBER only; ACTIVE shared workspace              |
| Leave                              | Non-owner; ACTIVE shared workspace; owner must transfer first                                  |
| Invite/revoke                      | OWNER/ADMIN; ACTIVE shared workspace; recipient always joins as MEMBER                         |
| List invitation metadata           | OWNER/ADMIN; readable shared workspace; email visible only in this administration context      |
| Archive/delete                     | OWNER only; shared workspace; no physical deletion                                             |
| Restore                            | OWNER with current ACTIVE membership; explicit restore from ARCHIVED/DELETED to ACTIVE         |
| Initiate/cancel ownership transfer | OWNER; ACTIVE shared workspace                                                                 |
| Accept transfer                    | Exact invited recipient; eligible ACTIVE verified customer/member; ACTIVE shared workspace     |

Archived workspaces permit reads; workspace/membership/invitation/transfer writes are blocked except the explicitly authorized owner lifecycle transitions. Deleted workspaces are hidden from ordinary reads/listings and mutations. The explicit OWNER restore endpoint can resolve a known deleted ID after validating the owner's retained active membership. Shared deletion preserves memberships, plans, tasks and audit relationships. Restore clears archived/deleted timestamps and returns the workspace to ACTIVE without rewriting child plan/task state. Pending ownership transfers are cancelled on archive/delete. Invitation links cannot be inspected/accepted while the workspace is inactive; restored unrevoked links still follow their original expiry and consumption rules.

There is no approved owner-departure-after-closure procedure to implement. The OWNER remains a historical/current membership through archive/delete and cannot use leave to bypass ownership transfer. PERSONAL membership expansion, transfer, archive/delete and departure are refused; a database trigger also prevents any additional personal membership row.

## Guard and transaction boundaries

Every operation uses CustomerGuard and the shared database-backed customer rate limiter. Mutating/scoped services recheck live session/account state inside the transaction, then derive role from the workspace's own ACTIVE membership. Frontend user IDs/roles never establish authority. Known IDs without membership produce scoped not-found responses. Members of one workspace cannot target member/invitation/transfer IDs from another.

Invitation inspection/acceptance necessarily precede membership: they require verified ACTIVE customer identity, the secret invitation bearer and an exact current normalized-email match. This is the explicit onboarding exception to pre-existing membership, not public workspace discovery. Creation is the other necessary exception; its owner membership is created in the same transaction.

Lock order: actor User row (NO KEY UPDATE), the established per-workspace advisory lock, workspace row, then relevant membership/task/child rows. NO KEY UPDATE permits other recipients' FK key-share checks and avoids cross-actor notification deadlocks. Departure locks its target membership before cleanup; the task assignment trigger takes a membership SHARE lock. Future task writers must use the same workspace-first ordering before member/task locks and must retry PostgreSQL deadlock/serialization failures. Ad hoc writers that ignore the ordering can be aborted by PostgreSQL; no endpoint bypasses the transaction on an error.

Ordinary workspace listing uses one SQL JOIN snapshot to keep active membership, role and deleted filtering consistent during removal. Scoped reads take the same workspace lock as membership mutations; operations after removal commit cannot reuse the old membership. Global customer sessions and memberships in other workspaces remain valid.

## BR-MEMBER-001 departure cleanup

The approved rule is recorded in docs/governance/LOCKED-RULES.md. For the affected workspace:

- Non-deleted TODO assignments in non-archived/non-deleted plans become unassigned and stay TODO.
- Non-deleted IN_PROGRESS assignments in those plans become unassigned and reset to TODO, preserving the established unassigned-TODO CHECK.
- COMPLETED task rows remain wholly untouched: original assignee/status and all existing metadata/timestamps are preserved.
- Soft-deleted tasks and tasks in archived/deleted plans remain historical and unchanged.
- Live collaborator rows on non-deleted tasks in active plans are deactivated with removedAt; completed task collaboration relationships can be deactivated without changing the completed task itself. Frozen/removed-context collaboration history is retained in accordance with the existing read-only guards.
- Live assistance involving the departing helper/requester in active task contexts is cancelled, preventing duplicate live helper requests and later timeout approval. Terminal rejection/decline/cancellation records remain unchanged.
- Pending ownership transfers involving the departing member are cancelled. Historical membership is marked REMOVED, never deleted. Task creators, comments, User/Profile and historical activity remain intact.
- Assignment audits record prior assignee ID and explicit fromStatus/toStatus. Membership, role, collaborator, assistance and transfer changes receive their own safe audit/outbox events in the same transaction.

**Existing schema gap:** Task has no completedAt/completion timestamp column. This ticket does not infer or fabricate completion times or introduce premature task endpoints. Tests compare completed rows in full before/after and verify creator/comments/history remain unchanged. CU-BE-006 must add a reviewed completion timestamp representation and migration before implementing task completion behavior, preserving approved BR-MEMBER-001. Future plan/task restoration must reconcile inactive assignees/collaborators inside the restore transaction before exposing active work. Historical assignment retention does not restore departed-user access.

## Invitations and ownership

Tokens are random 32-byte base64url values and only SHA-256 hashes are stored. Tokens are sent through the injectable customer email abstraction with kind WORKSPACE_INVITATION; they never appear in creation/list responses, audit, outbox or URLs. Expiry is an explicitly supplied future ISO date/time; no proposed seven-day default has been adopted. Product approval of default/maximum lifetimes remains open.

Inspection exposes only invitation/workspace IDs, destination name/kind and expiry after matching-email proof. It exposes no member list, description, private content, email addresses or security fields. Expired/revoked/consumed/mismatched links return the same scoped not-found envelope. Acceptance locks the workspace, rechecks token and account state, creates or reactivates one membership, then consumes and audits atomically. Rejoining always grants MEMBER; an earlier ADMIN role is not resurrected. Repeated/concurrent acceptance has one winner. Outstanding unexpired duplicates conflict; expired outstanding invitations are explicitly revoked/audited before replacement. Revocation is idempotent for already-revoked unconsumed records.

Ownership requests require a caller-specified future expiry and exactly one pending request per workspace. Initiation changes no role. Acceptance rechecks current owner, recipient eligibility and expiry; demotes the old OWNER to ADMIN, promotes the recipient, updates the workspace pointer and accepts the transfer in one transaction. Existing deferred one-owner checks remain in force. Expired acceptance commits EXPIRED before returning a conflict. Cancellation is current-OWNER-only; recipient departure and owner lifecycle closure also cancel pending requests. Expiry is enforced at every action, with lazy expiry on next initiation/acceptance/cancellation; a background sweeper is not implemented here.

## Projection, pagination and events

All list endpoints share limit (default 20, maximum 100), ascending UUID keyset cursor, and {items,nextCursor}. Cursors are values within the current scope, not a lookup that exposes another tenant. Mutation identifiers are UUID-validated. Strict DTOs reject role/userId/membership/kind changes outside explicit permitted fields.

Workspace responses contain only id, kind, status, name, description, ownerUserId, myRole, version, lifecycle timestamps and createdAt. Members expose membership/user IDs, role, displayName and joinedAt; no contact email, legal names, raw avatar keys or credentials. Deleted User/Profile names are masked to null. Invitation emails are confined to OWNER/ADMIN administration responses. All workspace responses, including safe errors, use Cache-Control: no-store. Error envelopes/correlation UUIDs remain unchanged.

Audit and outbox contain fixed action/type names, scoped record IDs, permitted role/status transitions and changed-field names, never customer text/email/token values. Ownership notification rows are persisted transactionally for the relevant participants; membership removal/role notifications are persisted with generic identifier payloads. Outbox/notification records are not proof of external delivery. No notification read API, realtime fan-out or general messaging feature was added.

Workspace email dispatch inherits the process-memory/best-effort delivery limit of the customer adapter. The configured gateway must support WORKSPACE_INVITATION and redact payloads. An owner/admin can revoke and reissue an undelivered invitation. Durable mail retries, processed-outbox delivery, alerting, notification preferences, retention and approved expiry policies remain operational/release work.

## Approved recipient decline — 2026-11-08

[CU-BE-OWNERSHIP-DECLINE-001](ownership-decline.md) adds designated eligible recipient refusal through the existing workflow. DECLINED is terminal and not accepted ownership; one owner and recipient roles remain unchanged. Exact still-authorized replays do not duplicate audits/notices. Owner cancellation/expiry, pending uniqueness and future independently valid initiation retain their existing semantics. This new capability supersedes only the earlier R-01 missing-decline limitation, not its optional transfer-or-retain policy or any lifecycle execution gate.
