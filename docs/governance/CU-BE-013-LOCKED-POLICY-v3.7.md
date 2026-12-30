# CircleUp — CU-BE-013 Locked Policy v3.7

Status: APPROVED by product owner, 2026-10-25. Applies to MVP 1.0. Does not supersede existing workspace, task, chat, DM, PII or staff-authentication rules except where expressly noted.

## CU-TDISC-001 — Task discussions
- Task creator, current primary assignee, explicitly registered collaborators, and active workspace OWNER/ADMIN may post task comments.
- All active workspace members may read permitted task discussions, consistent with workspace-wide plan visibility. Archived plans are read-only; deleted tasks/plans/workspaces are not accessible through ordinary endpoints.
- Authors may edit their own comments within 15 minutes of creation, subject to current workspace/task access and optimistic concurrency. Authors may soft-delete their own comments while authorized.
- Authorized task participants may attach supporting files through the existing CU-BE-012 secure-file workflow; no scanning/authorization bypass. File attachment permissions must remain no broader than applicable task and workspace permissions.
- Comments, edits, deletions, moderation and attachment changes must be audited without copying private bodies or file contents into generic logs/events.
- A commenter gains no additional rights to change task requirements, assignee, progress/status, collaborator lists or deletion status.

## CU-MOD-001 — Management role boundaries
- SUPER_ADMIN: full **supported** platform moderation and case operations, but case-scoped purpose-bound private evidence access and immutable audit still apply. No unrestricted browsing of DMs, credentials, or unrelated private user content.
- ADMIN: review reports, take supported authorized moderation actions, resolve cases and review eligible appeals, subject to scope and separation-of-duty checks.
- OPS: view technical incident metrics and minimal, non-content case metadata required for operations; no default private-message evidence access or moderation decision authority.
- CUSTOMER_SERVICE: receive complaints, create support cases and escalate reports; no default private-message evidence access or moderation decision authority.
- Workspace OWNER/ADMIN may moderate reported messages only in their own workspace, per CU-BE-010 rules. They gain no DM access from workspace role.
- All moderation and case actions require current staff authentication, mandatory MFA, role/permission enforcement, explicit purpose, and audit.

## CU-MOD-002 — Reports, evidence and actions
- Reporting is tied to a concrete item and version where supported (workspace chat/DM/task comment), and may include a reason submitted by the reporting person.
- Evidence must be scoped to the reported content and minimum metadata needed to investigate, never a general inbox/history browser. Existing workspace moderation remains constrained to the reported message without surrounding history unless separately approved.
- Supported case actions must be explicit and reversible where feasible (e.g., hide/unhide reported content); no silent rewriting, blanket message access or permanent erasure from an ordinary moderation endpoint.
- Every evidence access, action, reason, reviewer and reversal is audited. Safe generic notifications must not include private report details.
- Content removed from ordinary views may still be retained under a separately approved privacy/retention/legal-hold policy.

## CU-APPEAL-001 — Appeals
- Affected users may file an appeal against supported moderation decisions.
- A different authorized reviewer should decide the appeal where staffing permits; a reviewer must not approve their own prior decision when an eligible alternative is available. If no alternative is available, escalate or keep pending rather than silently fabricate independent review.
- Record original decision, appeal, reviewer, outcome, rationale and timestamps; notify the affected user using privacy-safe content.
- Reversal must not erase historical audit/evidence records.

## CU-PRIV-001 — Retention boundary
- Evidence access, retention, legal holds, DSAR/erasure, physical purge and backup expiry are **not** approved with specific durations in this ticket. Do not invent expiry values or purge routines.
- Implement safe data references, audit, hold-aware safeguards and fail-closed access only to the extent current approved rules permit; keep unresolved policy/operational issues open in docs/governance/BACKEND-EXIT-GATES.md.

## Existing baseline preserved
- User vs Profile separation; customer vs ManagementStaff identities; workspace OWNER/ADMIN/MEMBER different from platform staff roles.
- Plan collaboration vs task-author/assignee permissions, BR-MEMBER-001 departed assignee history, soft deletion, volunteer and assistance rules including 24-hour auto-approval and rejection finality.
- Private DMs accessible only to participants in ordinary use; workspace staff and management personnel cannot browse private DMs by default.
- Chat v3.4 history epochs, message edits/deletions, rate limits and reported-message moderation.
- CU-BE-012 quarantine/scan/READY-only file access and 25 MB / 500 MB / five attachments limits.
- Voice/video remains v1.1, not MVP 1.0.

## Implementation gates
- Do not start CU-BE-013 against a configured database while migrations 9 and 10 remain unapplied; first run the separately approved identification, fresh backup, actual restore/rehearsal and controlled local deploy. Test suites may use disposable DBs.
- Do not widen reporting or evidence access beyond supported, approved cases; unknown exceptional situations fail closed and are entered in the exit-gate register.
- No production compliance, retention or moderation appeal SLA is claimed from this policy.

## BR-MOD-008 — Moderation Appeal Eligibility (explicit owner clarification)

Both the content author and the original reporter are eligible to appeal moderation decisions, subject to their involvement in the case.
1. Content authors may appeal removal, hiding, warnings, account restrictions or other moderation actions affecting their content or account.
2. Reporters may appeal dismissed reports, inadequate enforcement or decisions restoring reported content.
3. Appeals must reference an existing moderation case.
4. Each party may appeal only decisions affecting their own interests.
5. Appeals do not automatically reverse moderation decisions.
6. Appeals should be assigned to a different authorized reviewer where staffing permits.
7. Do not disclose the reporter's identity to the author or the author's unrelated PII to the reporter.
8. Restrict evidence access to the minimum information required for the appeal.
9. Audit appeal creation, reviewer access, decisions and reversals.
10. Enforce permissions in the backend, independently of frontend controls.

This clarifies appeal eligibility; it does not approve unimplemented warnings, account restrictions, unrelated enforcement powers or broader private-content access.
