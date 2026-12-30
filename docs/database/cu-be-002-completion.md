# CU-BE-002 completion report

Implemented the 37-model CircleUp domain schema on the existing CU-BE-001 foundation using pinned Prisma CLI/client/adapter 7.10.1 and PostgreSQL 17.7. No dependencies were downgraded or added. No business controllers, authentication flows or frontend code were implemented. Stop here before CU-BE-003.

## Deliverables

- prisma/schema.prisma: all reference customer, workspace, task, assistance, communications, staff and privacy domains; supported ESM generator; explicit scoped relations.
- prisma.config.ts: connection remains outside the schema; explicit versioned migration directory.
- prisma/migrations/20261024000100_initial_domain/migration.sql and migration_lock.toml: reviewed generated SQL plus PostgreSQL-only integrity constraints, partial unique indexes, immutable identity guards, deferred owner/DM/content constraints and concurrency locks. The migration is transactional.
- test/domain.integration.test.js: 25 actual PostgreSQL tests containing valid writes, rejected writes, deferred checks, generated Prisma writes and four concurrency scenarios.
- scripts/database/run-domain-tests.mjs: creates, migrates, checks, tests and drops only a uniquely named local disposable database. It does not migrate/reset the configured application database. Remote hosts are rejected.
- scripts/database/generate-docs.mjs and npm run db:docs: reproducible schema inventory, complete relationship diagram and scalar/enum field-level PII inventory.
- docs/database/schema.md, erd.md, erd.mmd, pii-register.md, integrity.md, schema-deviations.md and migrations.md: actual model/relationship/PII inventory, reference deviations and application responsibilities.
- README.md, package.json, CI workflow and docs/backend/SCHEMA-VALIDATION.md: setup, commands, CI domain suite and current evidence. Operational staff seed error wording now correctly says CU-BE-004 is required rather than claiming the model is missing.

Existing uncommitted CU-BE-001 edits and user-supplied handoff files were preserved. Previously user-deleted older foundation reports were not restored. The canonical reference schema and locked business-rule documents were not modified.

## Executed commands and actual outcomes

| Command/check                                                                               | Outcome                                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| npx prisma validate --schema docs/backend/schema.reference.prisma                           | Expected failure: P1012, unsupported datasource URL placement on pinned Prisma 7.10.1. Reference preserved.                                           |
| npm run prisma:format                                                                       | Passed for implemented schema.                                                                                                                        |
| npm run prisma:validate                                                                     | Passed for all 37 implemented models.                                                                                                                 |
| npm run prisma:generate                                                                     | Passed with installed 7.10.1 and existing ESM output/import conventions.                                                                              |
| npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output ... | Generated initial migration; SQL reviewed and extended before disposable application.                                                                 |
| npm run test:domain                                                                         | Passed: initial development migration applied, migration status up to date, 25 PostgreSQL tests passed, second deploy reported no pending migrations. |
| prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code   | Passed inside disposable runner: no difference detected. SQL-only behavior is separately tested.                                                      |
| npm run typecheck                                                                           | Passed.                                                                                                                                               |
| npm run lint                                                                                | Passed.                                                                                                                                               |
| npm test                                                                                    | Passed: 9 existing foundation tests; HTTP integration uses a mocked DatabaseService.                                                                  |
| npm run test:integration with TEST_DATABASE_URL from the ignored local environment          | Passed: 1 existing real PostgreSQL connection test.                                                                                                   |
| npm run db:docs                                                                             | Generated schema, diagram and PII register for all 37 models.                                                                                         |
| npm run format:check                                                                        | Passed.                                                                                                                                               |
| git diff --check                                                                            | Passed.                                                                                                                                               |

All 35 executed tests passed; none of those executions skipped tests. Directly invoking the domain test file without the runner's disposable URL intentionally skips it; CI and the reported run use the runner. No production data was changed. Test databases were removed in finally blocks. Existing local PostgreSQL remains running. No remote CI, deployed E2E, production migration, backup restore or operational staff provisioning success is claimed.

The first PostgreSQL test run caught shared trigger record-field resolution errors; those were fixed before final successful runs. An intermediate test extension also exposed a JavaScript quoting error, corrected before rerunning the suite. Final results above are from actual successful executions, not static inspection.

## Verified integrity

Tests cover ownerless/duplicate owners and atomic transfer; duplicate/removed memberships; cross-workspace plans, assignees, collaborators, comments and helpers; scalar assignee and unassigned TODO rules; email-bound single-use customer/staff invitations; assistance consent timing, uniqueness and irreversible rejection; exactly two canonical distinct DM participants; same-context replies and cursors; context-bound attachments and READY-only binding; textless attachment messages; soft deletion/restoration and archived plan guards; customer/staff identity/role separation; MFA material/setup checks; append-only audit and restrictive privacy/identity FKs. Concurrent tests cover owner removal vs transfer, single invitation consumption, canonical DM pair creation and last-content attachment removal.

## Remaining integrity and release risks

1. FKs constrain data relationships, not read authorization. Later services must enforce customer/staff token audiences, current tenant membership, endpoint-specific roles, account status, DM consent/blocking/departure policy and attachment downloads. Historical memberships and conversations intentionally survive account/member state changes.
2. Audit actor/workspace references are real Restrict FKs; polymorphic audit target type/ID pairs require transactional application validation. No invented universal target FK or unapproved target enum was introduced. JSON/free-text content still needs strict DTO/serializer/payload minimization.
3. Deferred owner/DM/message checks require atomic transactions. Mutations across multiple workspaces/conversations need consistent lock ordering and deadlock/serialization retries. SQL-only constraints must be retained and regression-tested through future migrations; a clean Prisma diff alone cannot prove them.
4. The live assistance uniqueness index includes approved requests; helper removal/cancellation must reconcile that state. Expired outstanding invitations must be revoked before replacement. There is no guessed invitation duration or data-retention default.
5. Customer/staff authentication, token rotation, seed idempotency, actual MFA verification/encryption and password rotation are not implemented by schema timestamps or synthetic tests. The explicit staff seed stays fail-closed for CU-BE-004.
6. Ordinary hard task deletion and audit mutation are blocked. Legal erasure, pseudonymization, hold resolution, audit retention and controlled privileged exceptions require reviewed privacy operations. Production least-privilege roles must prohibit trigger bypass/TRUNCATE; owner/superuser bypass is not prevented by application-table triggers.
7. Proposed privacy/product defaults, complete API contracts, production migration/rollback rehearsals and backup restore remain the approved later release gates. See the unchanged governance/communications docs.

## Recommended next ticket

CU-BE-003: implement customer-only User/Profile registration, verified-email account lifecycle, secure password hashing, one-use token consumption, session/refresh rotation and revocation using the validated schema. Review this ticket's transaction patterns and remaining risks first. Keep management credentials/audience separate and leave staff bootstrap/MFA implementation to CU-BE-004. No authentication implementation has begun in this ticket.
