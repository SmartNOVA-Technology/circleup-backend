# CU-BE-013 completion evidence — 2026-10-25

Status: complete local implementation, ready for ticket review; production release remains gated. No CU-BE-014, voice/video or frontend implementation.

Authoritative inputs: LOCKED-RULES.md, approved chat v3.4, DM v3.5 plus rate addendum v3.6, secure files v3.6, staff security/schema specifications, CU-BE-013 v3.7 and the explicit BR-MOD-008 answer. Required documents were accessible; existing Prisma, migrations, authorization, authentication, chat/DM gateway and notification/outbox code were inspected. Read-only preparation confirmed migrations nine and ten already applied to the configured local target.

Implemented task discussions (six operations), narrow platform case workflows (ten operations), and involved-party case/appeal endpoints (three operations). The canonical REST artifact is `docs/contracts/circleup-api-v0.13.0.json`: 154 business operations plus two liveness aliases across eleven domain artifacts. Older generated filenames remain compatibility aliases; URL prefix remains `/api/v1`. `implemented-routes.json` and the generated API inventory reconcile to actual Nest/Express registration, request validation and runtime response validation.

See [authorization and BR-MOD-008 matrix](../management/cu-be-013-authorization.md), [migration rationale and limits](../database/cu-be-013-migration.md), generated [schema](../database/schema.md), [ERD](../database/erd.mmd) and [field-level PII register](../database/pii-register.md). The reference schema and previous ten migrations are preserved. Five justified models and scoped additions yield 55 models and eleven migration files.

## Executed results

`npm run test:all`: **372 passed, zero failed/skipped**. A final focused `npm run test:moderation` rerun also passed **54/54** after tightening the customer appeal query projection. All **318 previously reported tests** remain and **54 new CU-BE-013 cases** pass. PostgreSQL suites use separately created/dropped local disposable databases, actual Nest HTTP and, for realtime checks, actual Socket.IO. File transport/scanner and credential-email integrations remain controlled test implementations.

| Suite                                            |  Passed |
| ------------------------------------------------ | ------: |
| Existing units and contract validation           |      38 |
| Prisma PostgreSQL adapter connection             |       1 |
| Customer authentication                          |      19 |
| Management authentication / MFA                  |      18 |
| Workspace / membership                           |      22 |
| Plans / tasks                                    |      28 |
| Volunteering / assistance                        |      24 |
| Notifications / outbox                           |      20 |
| Workspace chat                                   |      29 |
| Private DMs                                      |      30 |
| Secure files                                     |      64 |
| Domain database integrity                        |      25 |
| New discussions / reports / moderation / appeals |      54 |
| **Total**                                        | **372** |

New cases cover readers versus every permitted writer, no extra task rights, creator/assignee/collaborator boundaries, exact edit deadline and version races, tombstones, archived/deleted parents, tenant/cursor isolation, idempotency including UUID letter case, departure revocation, READY-only resource binding, independent configured resource counts, text-only operation without configured file services, attachment lifecycle/audit, stable report versions, private evidence isolation, all staff roles/purposes/MFA/revocation, scoped support escalation, immutable SQL history/FKs/checksums, both appeal parties/interests, different reviewer/no alternative, correct reversal direction, other pending appeals, stale/deleted source protection, publication rollback, notification minimization and authorized realtime invalidations.

| Check executed                                                                                        | Actual outcome                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run prisma:format`, `prisma:validate`, `prisma:generate`                                         | Passed; installed 7.10.1 retained                                                                                                                          |
| Versioned disposable `prisma migrate deploy`                                                          | Fresh deployment and synthetic ten-to-eleven upgrade passed                                                                                                |
| Disposable `prisma migrate status`                                                                    | Eleven applied, up to date                                                                                                                                 |
| Supported `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | No difference on migrated disposable databases                                                                                                             |
| SQL-only constraints, trigger enablement and invalid-write probes                                     | Passed; immutable case/decision/revision/appeal references and exact reversal/actor/source/version rules exercised                                         |
| Repeated disposable migration deploy                                                                  | No pending migrations; no reset or db push                                                                                                                 |
| Existing ten migration checksums                                                                      | All ten unchanged; applied disposable checksums match all eleven files                                                                                     |
| `npm run build`, `npm run typecheck`, `npm run lint`                                                  | Passed                                                                                                                                                     |
| `npm run format:check`                                                                                | Passed; approved user handoffs retain their reference formatting through existing ignore conventions                                                       |
| `npm run openapi:generate`, `npm run openapi:validate`                                                | Passed; eleven artifacts, 154 business + 2 liveness routes; controller/Express, DTO and actual-response contract checks passed                             |
| `npm run socket:validate`                                                                             | Passed; inherited catalog ten client handlers / three server event names; actual authorized moderation invalidation and staff socket rejection also tested |
| `npm run db:docs`                                                                                     | Generated schema, ERD and field-level PII register for 55 models                                                                                           |
| `npm audit --json`                                                                                    | Zero reported vulnerabilities across all severity categories                                                                                               |
| `git diff --check`                                                                                    | Passed                                                                                                                                                     |
| Configured target read-only inspection/status                                                         | Ten applied; only migration eleven pending, intentionally. Expected pending status is not claimed up to date                                               |
| Configured target supported comparison to saved migration-ten schema                                  | No difference                                                                                                                                              |
| Configured target data / migration-history fingerprints                                               | Exact match before/after: 50 application tables, one preserved pre-existing security-rate row, zero customer/business content rows, ten migration rows     |
| Configured Prisma PostgreSQL adapter smoke                                                            | `SELECT 1` passed inside an explicitly READ ONLY transaction                                                                                               |

Eight inherited chat/DM timestamp-boundary fixtures temporarily disable and restore their timestamp trigger inside disposable test transactions; this is the existing baseline fixture technique. New CU-BE-013 boundary tests disable no integrity guard. No configured/production guard was disabled or changed.

## Delivered changes and security findings

- `src/modules/discussions/`: strict DTOs, six customer routes and current task/workspace authority, versioned author lifecycle and secure resource association.
- `src/modules/moderation/`: source/report references, ten staff routes, three customer case/appeal routes, scoped permissions, live MFA checks and locks, independent assignment, immutable decisions/reversals, audited evidence and minimal projections.
- `prisma/schema.prisma` and migration eleven: five new models plus scoped additive fields/FKs/indexes/guards. Existing Prisma configuration, customer/staff identity split, prior migrations and locked rules are preserved.
- Existing chat/DM reports capture versions and create cases transactionally. Existing workspace moderation retains its role/history boundaries; reasons move to restricted immutable decisions instead of new generic audit metadata, including audited NO_CHANGE operations. Historical audit data is retained.
- Existing file access now checks comment visibility through metadata/content/resource-list/binding/deletion paths. File count/quota/scanning authority stays with CU-BE-012; no provider is activated.
- App wiring, no-store middleware, explicit management permissions, safe notification kinds/outbox suppression, OpenAPI/domain generation, disposable upgrade/test tooling and readiness/database/governance documentation are updated.

Case data queries select only required report text/version, identity flags, lifecycle flags and decision data. They do not load unrelated customer credential hashes, task/plan content or counterpart private appeal/rationale fields for customer responses. Staff MFA, role/session state, case scope, explicit purpose and audit are mandatory; SUPER_ADMIN has no broad browsing or independent-review bypass. All actual state/audit/outbox writes are transactional. Author deletion, later content changes and unavailable/blocked sources prevent unsafe reversal. Reporter inadequate-enforcement appeals reopen review without unhiding the reported item.

No production access review, real provider delivery, legal retention approval or runtime deployment approval was executed or claimed. Configured deployment/reset/restore, production infrastructure changes, external provider activation, physical purge and frontend integration were intentionally not performed under this ticket.

Remaining gates: controlled configured migration eleven; approved exceptional blocked/closed/deleted/unversioned/file-only evidence handling; legal retention/holds/DSAR/erasure/purge/backup expiry; human reviewer conflicts, access review, capacity, escalation/appeal-round policy and SLA; task-discussion product limits/recipient policy; production backup recovery/migration rehearsal/runtime privileges/secrets; real storage/scanning/email provider approvals and operational monitoring. Existing earlier release gates remain.

Recommendation: review CU-BE-013 and BR-MOD-008 evidence, then separately authorize controlled local migration eleven. Agree the next bounded backend milestone around outstanding privacy and operational readiness policy; no further feature ticket has been started.
