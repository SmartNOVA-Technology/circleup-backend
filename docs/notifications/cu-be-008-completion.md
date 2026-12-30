# CU-BE-008 completion report

Implemented for review on 2026-10-25. CU-BE-009 has not started. Notification reliability is implemented; provider activation, credential-mail durability and production policy gates remain explicitly open.

## Delivered

1. Customer notification inbox, unread count, pagination, read/unread/mark-all and persisted optional preferences, with recipient-scoped transactions, strict DTOs, explicit safe projections and unchanged customer/staff separation.
2. Existing-model transactional publication: immediate durable in-app availability; recipient/event deduplication; per-recipient channel outcomes and uniquely keyed EMAIL jobs in the expanded OutboxEvent model.
3. Independent compiled notification worker: PostgreSQL SKIP LOCKED claims, persisted 30-second leases with token fencing, restart recovery, five bounded retry attempts with exponential backoff/jitter, safe error codes and explicit DEAD state.
4. Provider-independent ordinary-email abstraction and configurable HTTPS gateway adapter, disabled by default, with template/event allowlists, five-second timeout, no redirects, credential isolation, safe acceptance recording and stable idempotency keys across uncertain acknowledgment/replay.
5. SUPER_ADMIN-only diagnostics, transactional audited per-DEAD-job replay, and explicit audited soft-retirement hook with active legal-hold protection. There are six customer and three operational REST operations; worker start/stop has no public route.
6. Seventh additive migration, preserving all previous migrations, pinned Prisma 7.10.1, the PostgreSQL adapter and 40-model architecture. Legacy notification content/read state and processed events are preserved without an email backfill burst.
7. Token-free customer security inbox events and existing workspace/task/assistance/ownership support. Existing credential-bearing delivery remains separate and best-effort, behind an explicit durable-delivery key-management release gate. Existing password-change email is not duplicated by generic delivery.
8. Delayed assistance reminder eligibility checks and recipient/final-event deduplication, preserving the CU-BE-007 workflow and all prior tests.
9. Generated notifications/operations OpenAPI, schema/ERD/field-level PII inventory, migration/security/operations documentation and backend exit-gate evidence register.

References: [behavior and operations](behavior.md), [migration](migration.md), [credential-mail gate](credential-delivery-gate.md), [OpenAPI](../contracts/notifications.openapi.json), [backend exit gates](../governance/BACKEND-EXIT-GATES.md).

## Executed results

| Check                                     | Actual final outcome                                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Prisma format / validate / generate       | Passed with installed 7.10.1                                                                                   |
| Fresh versioned migrations                | All seven applied to disposable local PostgreSQL                                                               |
| Six-to-seven upgrade                      | Passed with a read notification and processed outbox event inserted using the actual historical schema         |
| Existing historical upgrade fixtures      | Preserved plan/assistance upgrades passed through migration seven                                              |
| Prisma migrate status                     | Up to date on migrated disposable databases                                                                    |
| Prisma-supported migration diff           | No differences detected                                                                                        |
| Repeat migrate deploy                     | No pending migrations; successful no-op                                                                        |
| Foundation/customer/management unit suite | 19 passed                                                                                                      |
| PostgreSQL connection integration         | 1 passed                                                                                                       |
| Domain PostgreSQL integration             | 25 passed                                                                                                      |
| Customer HTTP suite                       | 19 passed                                                                                                      |
| Management HTTP suite                     | 18 passed                                                                                                      |
| Workspace HTTP suite                      | 22 passed                                                                                                      |
| Plan/task HTTP suite                      | 28 passed                                                                                                      |
| Assistance HTTP/worker suite              | 24 passed                                                                                                      |
| New notification/delivery suite           | 20 passed                                                                                                      |
| Total executed automated tests            | **176 passed**, including all previous 156; none left skipped                                                  |
| Compiled worker processes                 | Assistance process preserved; notification process launched against disposable DB and processed committed work |
| Build / TypeScript typecheck              | Passed                                                                                                         |
| ESLint / Prettier / Git diff whitespace   | Passed                                                                                                         |
| OpenAPI generate/validate/drift checks    | Passed for existing 75 + new 9 operations                                                                      |
| Schema/ERD/field-level PII generation     | Passed for 40 models                                                                                           |
| Dependency audit                          | Zero known vulnerabilities                                                                                     |

New tests cover recipient isolation/counts/pagination/read state; persisted preferences and mandatory categories; transactional publication rollback; worker concurrency; crash after provider acceptance; stale-owner fencing; stable-key retries after lost local acknowledgment; exponential scheduling/dead letters; privileged concurrent replay and audit rollback; controlled timeout/uncertain gateway outcomes; disabled/insecure configuration; immutable bindings; safe secret/PII projection; historical upgrade preservation; explicit retirement; staff/customer authorization; compiled worker execution; delayed rejected-assistance reminder suppression and final-event uniqueness; and verification tokens remaining outside generic persistence.

PostgreSQL, versioned migrations, HTTP guards/JWT/session checks and compiled processes are real. External email is controlled: a test adapter captures/deduplicates acceptance and injected errors, and fetch is intercepted for gateway behavior. No real provider, SMTP acceptance/mailbox delivery, production worker deployment or cross-repository frontend E2E was executed or claimed. Tests control injectable worker time; production has no mutable clock endpoint.

Initial new-suite runs exposed an incomplete staff-session fixture, child availability using a different clock from controlled scheduling, and an audit-failure spy that targeted the outer Prisma delegate instead of the transactional audit boundary. Those were corrected; final tests verify actual rollback and pass. Failed initial runs are not counted as successful validation.

All migration runners created/migrated/dropped only their own uniquely named local databases. No production/application database reset/migration, db push, trigger disable, bearer-token backfill or provider activation occurred. Existing working-tree changes and deletions were preserved; nothing was committed or pushed.

## Configuration and remaining gates

- **Ordinary email:** disabled by default. Activation requires approved HTTPS URL, dedicated secret, NOTIFICATION_EMAIL_ENABLED=true and NOTIFICATION_EMAIL_IDEMPOTENCY_CONFIRMED=true. Confirm durable gateway acceptance, key/payload semantics and deduplication scope/lifetime before activation. ACCEPTED is gateway acceptance, not delivered mail. External exactly-once delivery remains conditional on provider behavior and cannot be guaranteed by database state.
- **Credential emails:** verification/reset/workspace and staff invitation/setup bearers retain their current secure separate path. Crash recovery remains best-effort until dedicated key-management/durable-submission design is approved; generic safePayload must never become a credential queue. This is an explicit production release blocker, not an implemented durability claim.
- **Preferences/retention:** security/authorization cannot be disabled. Review optional category defaults, per-record retirement approval, retention/erasure/hold/backups and old push-setting treatment. No automatic TTL, quiet-hour/digest/marketing policy or mobile push provider was introduced.
- **Operations:** supervise both workers, monitor pending/retry/dead/overdue counts and safe operational events, synchronize clocks, verify runtime DB privileges and backups/rollback, and review performance under production load. Disabled-provider dead letters require deliberate reviewed replay after configuration; completed/retired work cannot be forced through replay. Already accepted/in-flight messages cannot be recalled.
- **Legacy history:** original records remain visible/read as before, with unknown old email state marked LEGACY. They are not automatically re-emailed or deduplicated destructively. Existing unknown task assignment, plan duplication and other earlier policy gaps remain recorded in the exit-gate register.

## Recommendation

Review CU-BE-008, then proceed to **CU-BE-009 — API Contract Reconciliation and Backend Exit-Gate Review** for the implemented surface and explicitly inventory remaining product gaps. Resolve provider/key-management/retention/operations decisions before production claims. Chat, direct messages, file sharing, mobile push, voice/video and frontend applications were not started.
