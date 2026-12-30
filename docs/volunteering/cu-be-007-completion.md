# CU-BE-007 completion report

Implemented for review on 2026-10-25. CU-BE-008 has not started.

## Delivered

- Atomic single-winner task volunteering, VOLUNTEERED assignment source, current-version enforcement and repeat-claim prevention without losing task lifecycle/completion history.
- Scoped assistance request/list/inspect, helper consent/decline, creator/OWNER/ADMIN review, rejection and permitted pending cancellation: nine customer HTTP operations with strict DTOs and minimized projections.
- Durable persisted 24-hour deadlines and one-time hour-20 reminder intent. Independent compiled NestJS worker with database-backed polling, transactional rechecks, bounded retries, restart recovery and safe multiple-worker operation.
- Automatic approvals explicitly identified as SYSTEM: no customer audit actor or human reviewer is fabricated. Collaborator additions remain permission-neutral; original assignment, other tasks and completed history are preserved.
- Transactional audits, outbox and recipient notifications for all workflow events, including the exact friendly rejection wording. No external notification delivery/provider is claimed.
- Cancellation hooks for departure, reassignment, archive/delete and restoration, preserving original frozen-parent SQL guards and BR-MEMBER-001.
- Sixth versioned migration adds nullable task assignment-history evidence and a reminder marker, preserving 40 models, Prisma 7.10.1, the first five migrations, authentication and database adapter configuration.
- Generated assistance OpenAPI, updated engineering/schema/ERD/field-level PII documentation, actual PostgreSQL/HTTP tests and CI integration.

See [behavior/operations](behavior.md), [migration/legacy review](migration.md), [OpenAPI](../contracts/assistance.openapi.json), [schema](../database/schema.md), [ERD](../database/erd.md), and [PII register](../database/pii-register.md).

## Executed results

| Check                                                 | Actual final outcome                                                         |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| Prisma format / validate / generate                   | Passed with pinned 7.10.1                                                    |
| Fresh disposable PostgreSQL migration deployment      | All six migrations applied                                                   |
| Five-to-six migration upgrade                         | Passed with frozen assigned/completed and unknown unassigned legacy fixtures |
| Four-to-five-to-six upgrade                           | Passed in the preserved plan/task suite                                      |
| Prisma migrate status                                 | Up to date on migrated disposable databases                                  |
| Prisma-supported migration diff                       | No differences detected                                                      |
| Repeat migration deploy                               | No pending migrations; successful no-op                                      |
| Foundation/customer/management unit tests             | 19 passed                                                                    |
| Existing PostgreSQL connection integration            | 1 passed                                                                     |
| Existing domain PostgreSQL integration                | 25 passed                                                                    |
| Existing customer HTTP tests                          | 19 passed                                                                    |
| Existing management HTTP tests                        | 18 passed                                                                    |
| Existing workspace HTTP tests                         | 22 passed                                                                    |
| Existing plan/task HTTP tests                         | 28 passed                                                                    |
| New volunteering/assistance tests                     | 24 passed                                                                    |
| Total executed automated tests                        | **156 passed**, including all 132 previous tests; none left skipped          |
| Build / TypeScript typecheck                          | Passed                                                                       |
| ESLint / Prettier                                     | Passed                                                                       |
| OpenAPI generation and regeneration/validation checks | Passed: existing 66 operations plus 9 assistance operations                  |
| Schema/ERD/field-level PII generation                 | Passed for 40 models                                                         |
| Git diff whitespace check                             | Passed                                                                       |
| Dependency audit                                      | Zero known vulnerabilities                                                   |

The new suite uses real PostgreSQL migrations, real HTTP guards/JWT/session checks, actual constraints and concurrent transactions. It covers claims, duplicate requests/decisions, helper ownership of other tasks, reviewer permissions, rejection finality, reminder deduplication, no early approval, automatic approval, worker/manual races, worker failure/retry, participant departure/suspension, archival/deletion/restoration, reassignment invalidation, tenant isolation, collaborator overreach, audit/outbox rollback, event recipients, minimized responses and legacy-history restrictions.

A separate Node worker process is launched against the disposable database and stopped after proving persisted due work is processed. New worker instances and concurrent replicas also prove no process-memory job state is required. Time is controlled through a test-only provider override, using past acceptance times and present PostgreSQL time; no production clock override, mutable clock endpoint or database-clock bypass exists. External email is mocked as in the preserved fixtures; no external notification provider is used.

Initial compilation exposed cancellation-hook insertion in metadata-update methods; those misplaced hooks were removed. The real process test exposed a TS-runtime dependency-injection/startup issue, corrected by compiling the worker through the normal NestJS/TypeScript build and allowlisting its safe operational event names. Final tests use the corrected compiled executable. No failed/skipped run is counted as a passing check.

All migration tests created/migrated/dropped only uniquely named local disposable databases. No production/application database migration/reset, db push, trigger disable, production seed or fabricated historical backfill was performed. Existing working-tree changes/deletions and supplied documentation were preserved; nothing was committed or pushed.

## Remaining risks and operational work

1. **Worker deployment:** supervise the independent worker with the API's validated configuration and DB access. Database state survives downtime, but processing latency increases with downtime, backlog and contention. Monitor overdue requests and allowlisted failure events, synchronize clocks, and review performance/backup/rollback/runtime-role privileges. No production throughput or availability SLA was tested.
2. **Legacy assignment knowledge:** NULL explicitly means unknown pre-migration history. Such tasks are not claimable; OWNER/ADMIN can assign directly. False means a newly observed never-assigned task and true means observed assignment. Unknown cannot be fabricated into false. Authoritative legacy reconciliation needs separately reviewed evidence/policy, not a guessed backfill.
3. **Frozen legacy requests:** SQL-only read-only guards remain enforced. Polling does not mutate frozen task/plan history. Eligible restore transactions cancel stale pending requests before they can resume; production legacy cleanup outside restoration needs reviewed operational handling.
4. **Decision races:** the first transaction to commit a valid decision wins. A rejection already committed is final and cannot be auto-approved. A reviewer acting after a completed automatic approval receives 409; no retrospective revocation policy was invented. Already emitted historical reminder notifications are retained; resolved requests produce no future reminder intent.
5. **Approved-request reuse:** the original unique live index includes approvals. Direct collaborator removal does not reopen an old approval or trigger re-addition; duplicate assistance remains blocked by the existing index. Existing authorized collaborator management remains available. General revocation of already approved requests is not introduced here.
6. **Delivery and privacy:** notification/outbox records are persisted only. Delivery processing, provider integration, retries/deduplication at consumers, preferences, retention/erasure/legal-hold policy and alerting remain reviewed later scope. requestMessage/reviewReason remain private stored free text and are excluded from the new response/event projections.

## Recommendation

Review CU-BE-007, including legacy claim restrictions, worker deployment/monitoring and race semantics. Scope **CU-BE-008 — Notifications and Outbox Delivery** around approved channels/preferences, idempotent processing, durable retries, safe payloads and observable delivery outcomes. Obtain provider/policy decisions before external dispatch. Chat, direct messages, files, voice/video and frontend work were not started.
