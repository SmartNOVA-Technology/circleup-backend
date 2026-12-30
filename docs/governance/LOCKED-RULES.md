# Canonical approved business rules

## Identity
- Customer `User` handles auth/account status; `Profile` handles display/personal fields. Independent `ManagementStaff` identity and sessions. Never mix user/workspace roles with staff roles.
- Customer email verification required before ACTIVE/protected access; staff invitation-only accounts with MFA. Initial SUPER_ADMIN seeded explicitly via backend environment; forced password rotation and MFA enrollment before full access.

## Repository contract
- Three Git repositories: users frontend (Next.js web + Expo mobile), internal management frontend (Next.js), backend (NestJS + Prisma + PostgreSQL). No single monorepo.

## Workspaces, plans, invitations
- Workspace OWNER/ADMIN/MEMBER are customer roles, scoped per workspace; separate staff roles SUPER_ADMIN/ADMIN/OPS/CUSTOMER_SERVICE.
- Workspace invitations ONLY, created/revoked by workspace OWNER/ADMIN. Single-use and email-bound to verified account. Invite expiry default proposed 7 days, pending final sign-off.
- Every active workspace member can create, view and edit active workspace plans. Only plan creator, OWNER or ADMIN may archive own/other plans according to role; archived plans read-only.
- OWNER controls ownership transfer; recommended recipient acceptance and atomic transfer. Personal workspace is private and non-transferable.

## Tasks
- Single primary assignee; optional collaborators; unassigned tasks permitted.
- Creator/OWNER/ADMIN can make initial assignment; task creator may self-assign; only OWNER/ADMIN reassign existing assignee.
- Creator/OWNER/ADMIN edit requirements; assignee/OWNER/ADMIN change TODO/IN_PROGRESS/COMPLETED freely with audit, but an unassigned task remains TODO. Collaborators do not gain completion or requirement-edit rights.
- All workspace members can view tasks; collaborator may comment, discuss and attach supporting resources. Creator/OWNER/ADMIN control collaborator list. Primary assignee can suggest/request helpers.
- Creator/OWNER/ADMIN can soft-delete/restore tasks; removed tasks excluded from active progress, reminders and listings. Restoration and deletion logged. No ordinary permanent erasure.
- Task progress = completed non-deleted tasks / total non-deleted tasks, 0% for no tasks. Archived plan's tasks read-only.

## Volunteering and assistance
- Eligible active member can claim an unassigned task (single winner, atomic transaction). Claimed assignee has all normal assignee abilities, including requesting help.
- Requested helper (may already own another task) must explicitly accept. This starts a 24-hour approval window for task creator/OWNER/ADMIN; approval is immediate, rejection is final for that request and cancels all automatic approval/reminders.
- If *no authorized decision* within 24 hours after acceptance, auto-approve after rechecking task active, member eligibility, no rejection/cancellation, helper consent; log as AUTO_APPROVED (not as affirmative admin consent). Notify reviewers at start, propose 20h warning, notify participants after resolution. Reminder timing is proposed operational default.
- Rejection language: “Assistance request declined.” Notify requester and helper; preserve original assignee/other tasks; log reviewer and optional reason. Reject always defeats timeout.

## Staff
- SUPER_ADMIN full supported administrative operational authority, but mandatory privacy controls, lawful basis, strong authentication and audit requirements cannot be bypassed.
- ADMIN, OPS, CUSTOMER_SERVICE have restricted API-scoped capabilities. Staff auth sessions/MFA independent of users. Customer workspace OWNER does NOT grant management UI access.
- Customer private content is not generally visible to staff; any exceptional access requires policy and auditing.

## Chat feature added in v3.1
- BR-CHAT-001: customer GROUP/BUSINESS workspaces gain a private chat room for active verified workspace members, alongside plans and tasks. Chat does not grant task permissions; customer workspace OWNER remains separate from internal staff roles. See `chat/` for proposed defaults and explicit open decisions.

## BR-MEMBER-001 — Task Assignment on Member Departure (explicitly approved during CU-BE-005)

When a member leaves or is removed from a workspace:
1. TODO tasks assigned to the departing member become unassigned and remain TODO.
2. IN_PROGRESS tasks assigned to the departing member become unassigned and reset to TODO.
3. COMPLETED tasks retain their original assignee, completion timestamp and COMPLETED status as historical records.
4. Soft-deleted tasks and tasks in archived plans preserve their historical assignment and lifecycle state.
5. Remove or deactivate the departing member's active collaborator relationships without destroying historical activity records.
6. Immediately revoke the departing member's workspace access.
7. Preserve task creator identity, comments and audit history, subject to approved privacy and erasure policies.
8. Perform necessary changes transactionally; audit modified assignments and statuses.
9. Preserve PostgreSQL integrity constraints; do not weaken rules for cleanup.
10. Integration tests must cover every status, archived plans, soft-deleted tasks, cross-workspace isolation and concurrent departure/reassignment.

## CU-BE-013 / BR-MOD-008 — approved appeal eligibility clarification

The content author and original reporter may appeal existing supported decisions affecting their own interests. Authors may contest enforcement affecting their content/account; reporters may contest dismissal, inadequate enforcement or restoration. Filing never automatically reverses a decision. Require an authorized independent reviewer where available; otherwise keep pending/escalated. Conceal counterpart identity and unrelated PII, minimize evidence, and audit creation, reviewer access, outcomes and reversals. Enforce these rules in the backend. The full expressly approved clarification is in [CU-BE-013 v3.7](CU-BE-013-LOCKED-POLICY-v3.7.md#br-mod-008--moderation-appeal-eligibility-explicit-owner-clarification); it grants no new bans, warnings, account restrictions or general private-content access. All previously locked rules remain in force.
