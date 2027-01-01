# CU-BE-014 R-02 — temporary deactivation: tasks and assistance (implementation contract for review)

Status: **product direction supplied; execution and integration are not yet authorized**. Date: 2026-12-30. This contract supplements—not replaces—`docs/governance/LOCKED-RULES.md`, BR-MEMBER-001, and the deployed fifteen-migration backend. It does not activate account deactivation.

## Existing behavior that must remain intact

- A task has **one primary assignee** and optional collaborators. Only an eligible active member may claim an **unassigned** task; the successful atomic claim assigns that member as primary (single winner). No independent approval is invented for a claim where the existing contract does not require it.
- A current assignee may request a helper. The helper explicitly **accepts**, and the task creator/OWNER/ADMIN **approves** (or existing eligible 24-hour review timeout auto-approves after rechecks). This makes the helper a **task collaborator**, not the primary assignee and not an owner/administrator.
- Current active helpers may communicate through only their existing consented private-DM relationship and authorized workspace/task discussion access. Assistance acceptance alone must **not** create a DM conversation or bypass DM first-contact consent. A private chat may be offered/initiated using the ordinary DM consent flow.
- The task creator/OWNER/ADMIN can initially assign, while only OWNER/ADMIN can reassign/unassign once assignment history exists. Helpers never acquire status, requirement editing, or reassignment privileges merely by helping.
- Departure behavior BR-MEMBER-001 is already implemented; temporary **account deactivation is distinct from workspace departure** and should not silently delete memberships or apply all departure consequences.

## Approved product direction for future R-02 execution

1. Preserve COMPLETED tasks and completion evidence, historical assignee IDs, comments, collaborator history, audits, and already-committed decisions. Preserve archived/soft-deleted work without silently reopening it.
2. For active writable TODO/IN_PROGRESS tasks whose primary assignee becomes inactive through a future **verified, authorized** account deactivation, remove the **active assignment**, leave the task **unassigned and TODO**, clear its active assignment source as required by existing guards, increment version, and record auditable from/to assignment/status. This is a **future lifecycle transaction**, not a change that runs today. A later reactivation never automatically reclaims an assignment.
3. An eligible active member can use the **existing single-winner claim** for an unassigned claimable task; that member becomes primary. An eligible volunteer who follows the **assistance** workflow becomes a helper/collaborator only after explicit helper consent and authorized approval, or a safe preexisting auto-approval when all prerequisites remain valid.
4. OWNER/ADMIN can deliberately reassign a task to an eligible, consenting volunteer through the existing authorized reassignment workflow; they may self-assign and then complete using existing task-status permissions. Neither a pending help request nor a DM message grants completion authority.
5. If no eligible primary replacement is available, keep the task unassigned, TODO, visible to existing authorized workspace members, and awaiting an authorized assignment or atomic claim. Do not appoint a volunteer automatically based on prior expressions of interest.
6. Do not auto-approve assistance if the requesting assignee, proposed helper, task/workspace, or any required consent/role becomes ineligible. Worker deadlines (including the existing 20-hour reminder and 24-hour auto-approval policy) must recheck the **committed current** identity, membership, consent, assignment and task version under existing locks immediately before effects. If an inactive participant is detected, **fail closed** and do not mint AUTO_APPROVED. A new terminal cancellation/paused state or notification policy is **not** approved by this document.
7. Protect accepted assistance relationships and historical provenance. Determine separately whether an already-approved helper remains a collaborator after the primary assignment is released; never silently convert the helper to primary, destroy their accepted historical evidence, or permit stale background jobs to revive ineligible work.
8. R-01 remains: shared OWNER can transfer with recipient acceptance or retain dormant ownership during temporary deactivation. Retained owner privileges are unavailable until separately verified reactivation; ADMIN/MEMBER permissions remain in force. Permanent account closure is not a shortcut.
9. No automatic access to private DM messages, conversation lists, files, voice notes, or deleted-workspace content follows from assignment, collaboration, deactivation, or retained ownership. Privacy and file accounting remain independently gated.

## Mandatory implementation boundary

Before changing runtime behavior, inspect and reconcile:

- `docs/governance/LOCKED-RULES.md`, `docs/plans/behavior.md`, current assistance service/worker and the existing BR-MEMBER-001 departure logic.
- `docs/privacy/CU-BE-014-DECISION-REGISTER.md`, R-01 preparation contract, A.2 lifecycle design, identity/session and worker fencing.
- Task.assigneeId, status, assignmentSource, collaborator history, assistance request state/timers, and PostgreSQL invariants.
- Expired, revoked, rejected, accepted and concurrently re-assigned assistance requests; archived/deleted tasks and workspaces.

**Still requires decisions before execution:** precise existing-assistance state when the original requester deactivates; treatment of approved helpers on unassigned tasks; notification wording/recipient scope; whether a deactivated helper's collaborator relationship is temporarily inaccessible or lifecycle-retired; version/receipt proof, security policy and timing/capacity requirements. Do not invent enum/status, numerical grace, auto-promotion, or privacy exception.

## Required future tests (not executed by this documentation change)

- TODO/IN_PROGRESS assigned to deactivating member: unassign and TODO with version, audit and no historical erasure; complete/archived/deleted unchanged.
- Existing collaborator/volunteer histories; claim-versus-reassignment single-winner; assist-versus-primary authorization; eligible OWNER/ADMIN self-assignment and status completion.
- Multiple workspaces, retained OWNER case, creator/OWNER/ADMIN permissions, other member rights, and cross-workspace privacy.
- Deactivation races with completion, assignment, claim, request acceptance/approval/rejection, 20h reminder, 24h worker, retries, reactivation, and transfer acceptance.
- No AUTO_APPROVED after invalidated consent/identity/task; no stale outbox/socket/file access; no private-DM consent bypass.
- Full migrations/schema/readiness, SQL-only native probes, unrestricted `npm run test:all` zero skipped, and no configured source fixtures.
- Keep configured database untouched unless a separate specifically authorized migration/deployment is approved.

This document is an implementation **design and review input**, not a passing test, activated deactivation, approved new endpoint, or production release authorization.
