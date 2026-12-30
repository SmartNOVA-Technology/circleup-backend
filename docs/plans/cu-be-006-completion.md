# CU-BE-006 completion report

Completed for review on 2026-10-25. CU-BE-007 has not started.

## Deliverables

1. Implemented NestJS PlansModule and TasksModule, shared customer/workspace authorization, creator/administrative policies and explicit PII-safe projections. There are 17 versioned REST operations covering plans, tasks, initial assignment/reassignment, direct optional collaborator management, status, lifecycle and progress.
2. Added versioned migration 20261025000100_task_completion. The original four migrations remain unchanged; there are still 40 Prisma models, pinned Prisma 7.10.1 and the existing PostgreSQL driver adapter/configuration.
3. Added nullable Task.completedAt, real database-clock transition timestamps, clearing on reopening, historical audit evidence and no-op preservation. Legacy completed tasks remain NULL until an actual new completion, without fabricated timestamps.
4. Implemented transactional restoration of departed-member assignments/collaborators, preserving completed assignee/status/completedAt and frozen deleted children. Existing PostgreSQL read-only/FK/ownership guards were not weakened.
5. Added mandatory resource versions, workspace/member/plan/task lock ordering, bounded eligible deadlock/serialization retries, and transactional audit/outbox events. Existing generic notification records are persisted for direct assignments/collaborator additions; no notification delivery system was implemented.
6. Generated and validated plans-tasks.openapi.json and preserved customer/staff/workspace contract checks. Regenerated schema documentation, ERD and field-level PII register including completedAt.
7. Added actual PostgreSQL/HTTP tests and CI integration. The standalone connection test now uses the disposable runner so an unset TEST_DATABASE_URL cannot silently skip it during the normal script.

Sources: [behavior and permissions](behavior.md), [migration review](migration.md), [OpenAPI](../contracts/plans-tasks.openapi.json), [schema](../database/schema.md), [ERD](../database/erd.md), [PII register](../database/pii-register.md).

## Executed validation

| Command/check                               | Actual final result                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| npm run prisma:format                       | Passed                                                                                      |
| npm run prisma:validate                     | Passed                                                                                      |
| Prisma generate (build/typecheck)           | Passed, installed 7.10.1                                                                    |
| Versioned migration deploy                  | Five migrations applied to fresh disposable local PostgreSQL databases                      |
| Four-to-five upgrade                        | Passed with a completed task inserted before migration five; legacy NULL timestamp verified |
| Prisma migrate status                       | Up to date on disposable migrated databases                                                 |
| Prisma-supported migration diff             | No difference detected                                                                      |
| Repeat migrate deploy                       | No pending migrations; successful no-op                                                     |
| npm test                                    | 19 passed: foundation/customer/management unit tests                                        |
| npm run test:domain                         | 25 passed                                                                                   |
| npm run test:auth                           | 19 passed                                                                                   |
| npm run test:management                     | 18 passed                                                                                   |
| npm run test:workspaces                     | 22 passed                                                                                   |
| npm run test:integration                    | 1 passed against disposable PostgreSQL                                                      |
| npm run test:plans                          | 28 passed against real PostgreSQL and HTTP                                                  |
| Total automated tests                       | **132 passed**, including all previous 104 and 28 new tests; no tests left skipped          |
| npm run build / npm run typecheck           | Passed                                                                                      |
| npm run lint                                | Passed                                                                                      |
| npm run format:check                        | Passed                                                                                      |
| npm run openapi:generate / openapi:validate | Passed: customer 12, management 18, workspace 19, plan/task 17 operations                   |
| npm run db:docs                             | Generated schema/ERD/PII inventory for 40 models                                            |
| git diff --check                            | Passed                                                                                      |
| npm audit --audit-level=low                 | Zero known vulnerabilities                                                                  |

New coverage includes all six status transitions, real completion time, reopening/recompletion/no-op behavior, creator/assignee/admin/collaborator boundaries, collaborative plan editing versus destructive permissions, assignment/self-assignment/reassignment, unassigned-TODO enforcement, tenant/plan isolation, pagination/strict DTOs, archived/deleted restrictions, progress, departure/completed history, inactive assignment/collaborator restoration for archived/deleted plans and deleted tasks, concurrent updates/departure, audit rollback, retry boundaries and compatibility of original triggers.

PostgreSQL, migrations, HTTP guards and JWT/session checks are real. External email is replaced by a no-op capture; no real messages are sent. Retry classification/success/exhaustion includes fault-injected transaction failures, with a separate actual PostgreSQL-raised SQLSTATE 40001 test proving three rollback-safe attempts and no leaked outbox records. Concurrent HTTP operations run against actual database transactions; no production load/deadlock stress test is claimed.

The first new-suite run had fixture/assertion failures (wrong audit timestamp field, floating-point expectation, invalid unverified-account fixture); the upgrade fixture also initially omitted Workspace.createdById. These were corrected and the final suite passed. The original standalone connection command initially skipped because TEST_DATABASE_URL was absent; routing it through the disposable runner produced an actual passing execution. No skipped check is being counted as a pass.

## Remaining risks and decisions

- **Plan duplication is unspecified:** no approved copy semantics exist for child tasks, assignments, status, collaborators, content or history. The optional duplication endpoint is deliberately not implemented. Review copy policy before adding it.
- **Legacy completion evidence remains unknown:** old completedAt NULL is intentional. Do not replace it with deployment time or generic updatedAt. Legacy unassigned rows without assignment audit evidence cannot prove earlier assignment history; they follow initial assignment eligibility, while recorded prior assignments require administrative reassignment. Any authoritative legacy reconciliation needs reviewed evidence and policy.
- **Throughput:** workspace serialization and membership SHARE locks favor integrity. Large workspaces/plans may need measured batching/lock optimization; no performance claim was validated. Retry attempts are bounded, and clients must handle 409 by refetching current state/version. Privileged writers must preserve lock order and application authorization/audit obligations.
- **Delivery and release operations:** outbox/notification records are transactional, but background delivery, processing idempotency, notification preferences and monitoring are not implemented in this ticket. Existing best-effort invite mail limitations and expiry-policy sign-off from CU-BE-005 remain. Retention/erasure/legal-hold policies remain subject to the approved release gates.
- **Deployment:** only disposable local databases were migrated. Production rollout, backups, table-lock impact, rollback and least-privilege runtime roles require operational review. No production migration, db push, destructive reset, production seed or data backfill was executed.

The working tree includes supplied documentation and prior-ticket changes/deletions. Nothing was committed or pushed, and unrelated existing changes were preserved.

## Recommendation for CU-BE-007

Review CU-BE-006 and then scope CU-BE-007 to approved volunteering/claim and assistance-consent/approval rules, including atomic single-winner claims, helper consent, final rejection overriding timeout, active-member/parent rechecks, audit/outbox atomicity and worker idempotency. Reuse the current authorization/lock/version/restore boundaries. Review any missing scheduler/delivery policy before implementing automatic approval. No CU-BE-007 workflows, chat, direct messages, attachments or frontend applications were started here.
