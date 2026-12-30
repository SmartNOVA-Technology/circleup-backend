# CU-BE-006 plans, tasks and progress

This ticket implements core plan/task operations only. Customer workspace roles remain separate from staff roles. No claim/volunteering, helper requests/consent/approval, messaging, files, frontend or notification-delivery worker is implemented.

## Permissions

All operations require a verified ACTIVE customer, a live customer session, and current ACTIVE membership in the exact workspace. Known plan/task identifiers alone grant no authority. Matching workspace, plan and task relationships are checked together. Archived workspaces permit reads; all mutations require ACTIVE workspace status. Deleted workspaces are hidden.

| Action                                                     | Permission                                                              |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| Create/read/list active plans and tasks; read progress     | Any active workspace member                                             |
| Edit active plan requirements                              | Any active workspace member, independent of plan creator                |
| Archive/soft-delete/restore plan                           | Plan creator, workspace OWNER or ADMIN                                  |
| Edit task requirements; delete/restore task                | Task creator, workspace OWNER or ADMIN                                  |
| Initial task assignment, including creator self-assignment | Task creator, OWNER or ADMIN; target must be eligible in this workspace |
| Reassign/unassign a task                                   | OWNER or ADMIN                                                          |
| Change task status                                         | Current primary assignee, OWNER or ADMIN; unassigned tasks remain TODO  |
| Directly manage optional collaborator list                 | Task creator, OWNER or ADMIN; eligible same-workspace members only      |

All members can create tasks and therefore make an initial assignment on their own new tasks. Request DTOs never accept creator, workspace, role, status, completion timestamp or audit identity fields. A collaborator gains no requirement-edit or status permission. Direct collaborator management uses existing TaskCollaborator rows; this is not a helper-request/approval workflow.

A currently assigned task always requires administrative reassignment. Once application audit evidence records a previous assignment, returning to unassigned does not reopen creator-only initial assignment rights. New task assignments, departure cleanup and restoration cleanup provide this evidence. Legacy unassigned rows without assignment evidence are treated as initial assignment; historical assignment evidence must not be fabricated. Further legacy-history reconciliation requires an approved migration/policy if authoritative external evidence exists.

Only title (nonblank, up to 240 characters), nullable description and nullable dueAt are editable requirements. dueAt accepts a timezone-bearing ISO date-time. Archived plans are readable, but requirements, new tasks and every task mutation are blocked. Explicit plan restoration clears archive/delete markers to ACTIVE, and plan deletion is an explicit authorized lifecycle exception for archived plans. There is no physical erasure route. Soft-deleted plans/tasks are hidden from ordinary lists/reads. Task restoration requires an already active parent plan; restore the plan first.

**Duplication:** no approved reference specifies whether to copy task statuses, assignments, collaborators, due dates, comments, attachments or history. No duplicate-plan endpoint or copying policy was invented. This optional scope remains a decision for review.

## Status, timestamps and audit

New API-created tasks are always TODO with completedAt NULL. Assigned tasks can move freely between TODO, IN_PROGRESS and COMPLETED according to the permission matrix. Unassignment resets status to TODO and clears assignmentSource; when it reopens completed work, it also produces a status-transition audit retaining the previous completedAt. Reassigning to another eligible assignee preserves current status and completion time until an explicit status transition.

The fifth migration adds nullable Task.completedAt TIMESTAMPTZ(3), with no default and no backfill. Existing completed rows retain NULL, meaning the actual completion time is unknown. NULL does not mean unfinished when status is COMPLETED. Counts use status, never timestamp nullability.

A PostgreSQL trigger records clock_timestamp() on actual transitions into COMPLETED (also direct post-migration inserts already completed), clears it on transitions out of COMPLETED, and rejects changes to completion evidence without a status change. The service does not accept client timestamps. Database-only fixture inserts are not public task creation APIs. The original unassigned-TODO, assignment-source, tenant, immutable-scope and archived-parent guards remain intact.

Each application status change records actor, task, fromStatus, toStatus, occurredAt and previous/current completion times in AuditEvent. Audit/outbox writes are in the same transaction. A repeated permitted request with unchanged state and current version leaves updatedAt/completedAt/version unchanged and adds no audit/outbox/notification rows. Stale versions still return 409. Reopening a completed task retaining a departed assignee requires OWNER/ADMIN to reassign/unassign it first; the API returns 409 rather than enabling an inactive assignment. Historical completed evidence remains in audit after reopening.

## Departure and restoration

BR-MEMBER-001 remains binding. Departure clears active unfinished assignments and resets IN_PROGRESS to TODO, while completed, archived and soft-deleted history remains preserved, including the new completedAt. Workspace access is immediately revoked after departure commits; retaining a historical assignee ID does not confer access.

Plan restoration first clears the parent lifecycle markers inside the transaction, making its child writes legal under existing PostgreSQL guards. Before commit it reconciles every non-deleted task: inactive unfinished assignees are cleared, status becomes TODO, assignmentSource is cleared, and inactive collaborators are deactivated. Completed task assignee/status/completedAt are preserved. Soft-deleted child tasks remain untouched until explicitly restored.

Task restoration atomically clears its tombstone and reconciles inactive unfinished assignment in the same UPDATE, then deactivates inactive collaborators while the task is writable. Historical membership, creator identity, comments and audit references remain. Collaborator history uses removedAt and is never physically deleted. Reconciled tasks increment version, and changed relationships/statuses are audited. Any audit/constraint failure rolls back the entire restoration, including the parent's writable state.

## Concurrency, projections and progress

Every mutation requires the resource's current integer version. Successful changes increment it; stale requests return the existing 409 envelope, even when the payload now matches. Delete returns the updated resource/version to support later restoration. The workspace advisory/row lock serializes mutations with departure, role/lifecycle changes and ownership transfers. Lock order is actor User NO KEY UPDATE, existing workspace advisory/row lock, workspace membership rows ordered by userId with SHARE locks, plan, then tasks/children in deterministic order. This deliberately coarse lock is safe but may limit throughput for very large workspaces.

Transactions retry only PostgreSQL deadlock/serialization aborts (Prisma P2034 or P2010 SQLSTATE 40P01/40001), at most three attempts with a short jittered delay. Exhaustion returns 409. Retry callbacks contain database effects only; no email or external notification is dispatched before commit. The tests exercise an actual server-raised serialization error and prove rollback on all retries, plus real concurrent HTTP edits/departure. Bounded retry success/exhaustion classification also has explicit fault-injected coverage. No production load/chaos test is claimed.

All routes are under /api/v1/workspaces/:workspaceId/plans, with tasks nested under :planId/tasks. Lists use the existing ascending UUID cursor, limit default 20 / maximum 100, and {items,nextCursor}. Explicit response projections contain resource IDs, requirements, lifecycle/version timestamps and task assignment/status; no emails, auth/security fields, legal names, management records or raw file keys. Collaborator output includes current active relationships only. All responses inherit no-store and safe error/correlation envelopes. Task/plan content is private workspace text; it is not copied into audit, outbox or notification payloads.

Progress is computed by one shared aggregation: completed non-deleted tasks / total non-deleted tasks × 100. TODO/IN_PROGRESS contribute to total, deleted tasks contribute to neither count, and empty plans return {total:0,completed:0,percent:0}. Percent is an unrounded JSON number; consumers should format for display. Plan list/detail and progress routes use the same calculation. Archived-plan reads retain historical progress. Completed contributions survive member departure. No cached counter can become stale.

Audit/outbox records accompany actual resource changes. Direct assignments and collaborator additions also persist generic recipient Notification records using the existing infrastructure. No notification API, preferences logic, realtime fan-out or delivery engine was added. Delivery durability, privacy retention/erasure policies, production migration/backup review and strict runtime database-role privileges remain release work.
