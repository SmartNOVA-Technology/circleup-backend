> CU-BE-008 update: 40 models, seven migrations. Recipient delivery state, preferences and leased outbox processing extend existing Notification/OutboxEvent models; no raw credential bearers are persisted. See ../notifications/migration.md and ../governance/BACKEND-EXIT-GATES.md. Earlier evidence remains historical.

> CU-BE-007 update: 40 models, six migrations. Task.everAssigned preserves observed assignment history; TaskAssistanceRequest.remindedAt deduplicates durable reminder intent. Earlier reports remain historical. See ../volunteering/migration.md and the CU-BE-007 completion report.

> CU-BE-006 update: 40 models, five migrations, nullable Task.completedAt with no legacy backfill. See ../plans/migration.md and ../plans/cu-be-006-completion.md. Earlier ticket evidence and the unvalidated reference draft remain historical.

> CU-BE-005 update: the Prisma schema remains 40 models. Four reviewed migrations are tested on disposable PostgreSQL; the fourth adds SQL-only workspace/BR-MEMBER-001 integrity. See ../workspaces/migration.md and the CU-BE-005 completion report. The current Task model has no completion timestamp field; that gap is explicitly recorded for CU-BE-006.

> CU-BE-004 update: the implemented count is 40, including staff-only challenge and recovery records. Three reviewed migrations are tested on disposable PostgreSQL. See ../management/schema-changes.md and the CU-BE-004 completion report for current evidence; earlier sections remain historical.

> CU-BE-003 update: the implemented count is now 38, including the additive AuthRateLimit security model. The original 37 domain models and initial migration remain preserved. See [auth schema changes](../auth/schema-changes.md) and the current auth completion report. The CU-BE-002 evidence below is historical.

# CU-BE-002 implemented validation evidence

The implemented working schema is `prisma/schema.prisma` and contains 37 models. The untouched `schema.reference.prisma` fails installed Prisma 7.10.1 validation with P1012 (datasource URL placement); it is retained as source evidence, not an executable schema.

The working schema passes pinned Prisma format, validate and generate. Its reviewed versioned migration applies to fresh disposable local PostgreSQL databases, migration status reports up to date, and actual PostgreSQL integration tests verify SQL-only constraints. See [CU-BE-002 completion](../database/cu-be-002-completion.md), [deviations](../database/schema-deviations.md) and [integrity responsibilities](../database/integrity.md) for actual results and limits.

The original static inventory below is preserved as historical handoff evidence, not a claim about current model count or current validation status.

# Static inventory and validation evidence

Models: 27 (`User, Profile, Session, AuthToken, Workspace, WorkspaceMember, WorkspaceInvitation, OwnershipTransfer, Plan, Task, TaskCollaborator, CollaboratorSuggestion, TaskComment, TaskAttachment, NotificationPreference, Notification, AuditEvent, OutboxEvent, ErasureRequest, LegalHold, TaskAssistanceRequest, ManagementStaff, ManagementCredential, ManagementSession, ManagementMfaFactor, ManagementInvitation, ManagementAuditEvent`).

- [x] User and Profile distinct
- [x] WorkspaceMember exists
- [x] ManagementStaff independent
- [x] AssistanceRequest exists
- [x] MFA factors exist
- [x] Task assignment source enum
- [x] Database provider postgres

**This is a textual/static check only.** Prisma CLI version check/validation, DB migrations and integration tests have NOT successfully run here; these are blocking checks on the developer machine/CI.
