# CU-BE-014A.1 — Non-destructive privacy-review intake completion

2026-11-01. Development implementation and synthetic disposable validation only. Authority: the owner's “CU-BE-014A.1 Implementation Authorization,” applying [final contract v1.0](CU-BE-014A.1-IMPLEMENTATION-CONTRACT.md) and [design OpenAPI](../contracts/CU-BE-014A.1-privacy-review.design.openapi.json). This is a review-intent receipt service, not statutory compliance, staffed processing, an export service or lifecycle execution.

## Implemented behavior and surface

Exactly four new REST operations, with the contract's operation IDs retained in the domain artifact and canonical `x-domain-operation-id` mapping:

| Operation                                     | Result                                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| POST `/api/v1/me/privacy/requests`            | 201 new CLOSURE_REVIEW/DEACTIVATION_REVIEW/EXPORT_REVIEW receipt; 200 identical retry; 409 changed intent/key reuse |
| GET `/api/v1/me/privacy/requests`             | Own UUID-keyset page, limit 20 by default / 1–100, subject-scoped cursor validation                                 |
| GET `/api/v1/me/privacy/requests/{requestId}` | Own immutable minimal receipt; foreign and missing IDs share 404                                                    |
| GET `/api/v1/me/privacy/dependencies`         | Snapshot-consistent, informational self-relationship flags only                                                     |

All requests require existing rate protection and live verified ACTIVE customer/session eligibility. Transactional actor-first rechecks close token-validation races. Subject is server-derived and every lookup is scoped in SQL. A staff bearer, workspace authority or matching email grants no access. Receipts stay RECEIVED/version 1; creation expectedVersion is 0, not a mutable API. Canonical SHA-256 intent is subject/kind/contract-bound, independent of JSON ordering and UUID case. Same-subject creation locks serialize identical retries and preserve exactly one creation audit; reads/replays append minimized audit transactionally. No result is returned when audit/query fails.

The five dependency flags use bounded EXISTS predicates over only owned workspaces, active self memberships, involved pending transfers and requester/helper assistance under eligible parent lifecycle. No legal-hold query, private-DM access, moderation evidence, counterpart identity, content, count, file/quota state or execution token is included. `reviewRequired` remains true; false flags are not clearance to execute. No dependency snapshot is stored in the receipt. All privacy responses/errors are no-store and use the existing safe error/correlation filter.

## Activation and release boundary

`PRIVACY_REVIEW_SYNTHETIC_ENABLED` defaults false. Enabling it requires NODE_ENV=test, a loopback PostgreSQL host and an operation-owned test database name matching the established random test namespace. Development/production application targets cannot activate it through this setting. There is no client/staff override and no production-approved activation path. Disabled valid requests return safe 503 without request persistence; normal authentication/input/rate failures remain authoritative.

No actual account deactivation/reactivation/closure, session revocation, workspace dissolution/PERSONAL retirement, cancellation/approval, staff privacy capability, export artifact/download, hold modification, retention/erasure worker, provider, frontend or calling feature was implemented. No configured application database was connected to, migrated, reset or written by this operation. Its last verified twelve-migration status is historical evidence, not a fresh database inspection.

## Database changes

Repository schema: **56 models / 514 scalar fields / 156 declared outbound FKs / thirteen migrations**. New [migration review](../database/cu-be-014a1-migration.md) documents exact checks, default, immutable guards, deferred creation-audit FK consistency and preservation checks. Only the new model and User/AuditEvent inverse relations are added. The twelve original migration files checksum-match the pre-operation snapshot. The new migration is ready only for the separately authorized controlled deployment procedure; no development or production deployment is claimed.

## Actual validation

**Full unrestricted `npm run test:all`: 508 passed, zero failed, zero skipped; exit 0.** All 422 prior tests are retained, plus 86 new privacy tests. There were fifteen suite selections (the first groups foundation/auth units/contracts/catalog tests). This is one complete successful unrestricted run; the earlier interrupted run is not presented as a second clean pass.

| Selection                                                          |  Passed |
| ------------------------------------------------------------------ | ------: |
| Foundation, customer/staff units, REST contracts, CHECK comparator |      82 |
| PostgreSQL adapter                                                 |       1 |
| Customer authentication                                            |      19 |
| Management authentication                                          |      18 |
| Workspaces                                                         |      22 |
| Plans/tasks                                                        |      28 |
| Volunteering/assistance                                            |      24 |
| Notifications/outbox                                               |      20 |
| Workspace chat                                                     |      29 |
| Private DMs                                                        |      30 |
| Secure files                                                       |      64 |
| Domain database integrity                                          |      25 |
| Discussions/moderation/appeals                                     |      54 |
| Timestamp/default regression                                       |       6 |
| Privacy-review PostgreSQL/HTTP                                     |      86 |
| **Total**                                                          | **508** |

Also passed: Prisma format/validate/generate at pinned 7.10.1; TypeScript build and no-emit typecheck; ESLint; generated OpenAPI/Express registration/DTO checks (158 business plus two liveness operations across twelve domain documents); unchanged Socket.IO contract validation; repository-configured formatting and Git whitespace checks. The final privacy tests additionally compare required fields/types/literals against the unchanged reviewed design.

Fresh disposable thirteen-migration deployments and the twelve-to-thirteen upgrade passed status, empty Prisma-supported drift and repeated-deployment no-op. The upgrade preserved original row fingerprints, all twelve history/checksum records, column types/defaults/nullability/collations, functions, existing enabled triggers, constraints and indexes. Only new-model objects and its four reverse-FK triggers on existing parent tables were added. The new audit constraint is validated independently at immediate-check and deferred commit boundaries, including foreign actor, missing/reused audit, immutable receipt, wrong metadata, SQL time/default, digest shape and temp-table substitution rejection. The separate eleven-to-twelve timestamp rehearsal and all former chat/DM boundary tests execute without skips or guard disabling.

**Original failed-attempt evidence retained:** the initial connection attempt to the local maintenance database was refused before database creation. Testing moved to a newly created independent PostgreSQL 17.7 container. The first focused new suite passed 71/76, with five fixture/catalog-read failures: an impossible ACTIVE-unverified row, mutation of immutable session expiry, nonexistent LEFT membership enum, invalid expired-transfer ordering and uncast PostgreSQL internal char. Fixtures were replaced with valid initial states/actual departure APIs and the catalog char was cast to text; no existing guard changed. The next focused run passed 76/76. Subsequent contract/security coverage expanded this to the final 86 tests. The first unrestricted attempt stopped at the old file-suite migration-count assertion (63 file tests passed, one expected twelve instead of thirteen); the matching old moderation count was corrected before the successful complete rerun. No behavioral assertion, timeout or historical migration was weakened.

All operation-owned test databases were dropped. Maintenance inspection found zero remaining test databases, and the temporary container/anonymous volume were removed. The configured application database was never connected to or modified. Private raw logs remain ignored under the operation's local evidence directory; no credentials, private backup location or real personal data are included here.

## Security, legal and operational findings

- Full dependency audit reports **ten moderate development-tooling findings**, rooted in minimatch globparts amplification advisory [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and propagated ESLint/typescript-eslint dependencies. No high/critical finding. Production-only audit reports **zero vulnerabilities**. No dependency version was changed and no forced downgrade/fix was applied; reviewed development-toolchain remediation remains open.
- Qualified review is still required for intake purpose/basis/jurisdictions, notices, access and per-field retention/disposal of request keys/digests/receipts/read audits. Immutability and an absent expiry do not authorize permanent retention. No statutory deadline, proof freshness, grace window, staff role or legal exception is invented.
- Production migration/backup recovery, runtime/migration/worker privilege separation, secret/KMS custody/rotation, deployed proxy/abuse/log controls, monitoring/clock uncertainty, provider/region/processor approvals and independent consumer/frontend E2E remain open. Existing restricted DM and scoped moderation rules are unchanged.
- Future lifecycle execution must resolve the recorded dissolution/retirement/proof/cancellation/staff/retention/export decisions separately. A.1 intake provides no execution permission or production readiness certification.

## Exact implementation file scope

Application/schema/config:

- `.env.example`, `package.json`, `prisma/schema.prisma`
- `prisma/migrations/20261101000100_privacy_review_intake/migration.sql`
- `src/common/http.ts`, `src/config/environment.ts`
- `src/modules/audit-privacy/audit-privacy.module.ts`
- `src/modules/audit-privacy/dto.ts`, `policy.ts`, `privacy-review.controller.ts`, `privacy-review.service.ts`

Verification/tooling:

- `scripts/auth/privacy-review-openapi.mjs`
- `scripts/contracts/generate.mjs`, `normalize.mjs`, `routes.mjs`
- `scripts/database/generate-docs.mjs`, `prepare-legacy.mjs`, `privacy-upgrade.mjs`, `timestamp-upgrade.mjs`, `run-all-tests.mjs`, `run-domain-tests.mjs`
- `test/contracts.test.js`, `test/privacy-review.e2e.test.js`, `test/timestamps.e2e.test.js`, `test/files.e2e.test.js`, `test/moderation.e2e.test.js`

Documentation/generated contracts:

- `docs/contracts/privacy-review.openapi.json`
- `docs/contracts/circleup-api-v0.9.0.json`, `circleup-api-v0.10.0.json`, `circleup-api-v0.11.0.json`, `circleup-api-v0.12.0.json`, `circleup-api-v0.13.0.json` (canonical/compatibility artifacts)
- `docs/contracts/implemented-routes.json`, `STATUS.md`
- `docs/readiness/api-operation-inventory.md`
- `docs/database/schema.md`, `pii-register.md`, `erd.md`, `erd.mmd`, `integrity.md`, `migrations.md`, `cu-be-014a1-migration.md`
- `docs/privacy/CU-BE-014-DECISION-REGISTER.md`, `CU-BE-014A-IMPLEMENTATION-SPEC.md`, `CU-BE-014A.1-IMPLEMENTATION-CONTRACT.md`, `cu-be-014a1-completion.md`
- `docs/governance/BACKEND-EXIT-GATES.md`

The historical draft-reconciliation artifact was regenerated/validated without introducing a privacy draft route. Prisma generation updates ignored generated-client/build outputs; private evidence helpers/logs are also ignored. The approved design OpenAPI, locked business rules, twelve prior SQL migrations, dependency versions and unrelated pre-existing workspace changes are preserved.

Stop after A.1. A.2 and all excluded execution remain unauthorized.
