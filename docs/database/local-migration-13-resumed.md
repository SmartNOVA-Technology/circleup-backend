# Controlled local migration thirteen — resumed execution

2026-11-06, America/Los_Angeles. Migration `20261101000100_privacy_review_intake`. The owner's “Resume Controlled Local Migration 13” instruction separately authorizes fresh preflight, actual restoration, rehearsal and conditional local development deployment. Prior [stopped preflight](local-migration-13-preflight.md), [offline investigation](local-postgres-recovery-investigation.md), [Phase A](recovery-phase-a-validation.md), [Phase B](recovery-phase-b-validation.md), [migration review](cu-be-014a1-migration.md) and [A.1 contract](../privacy/CU-BE-014A.1-IMPLEMENTATION-CONTRACT.md) remain unchanged as historical evidence.

## Live target and fresh inspection

The configured target was positively identified using Docker provenance, container-local read-only snapshots and a separate configured-credential host TCP read-only transaction. Recovery evidence was a comparison baseline, not a substitute for fresh inspection or backup.

| Item             | Verified result                                                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment      | NODE_ENV development; configured localhost:5432, database/role circleup                                                                                                                |
| Docker           | Original desktop-linux context and recorded local daemon identity; local Unix-socket connection                                                                                        |
| Original volume  | Existing `circleup-backend_postgres_data`; accepted creation metadata, labels and mountpoint; only the accepted recovery container consumes it                                         |
| Runtime          | Accepted Phase B recovery configuration preserved: exact pinned image, direct non-initializing entrypoint, read-only root, original external volume, unchanged runtime command         |
| Image            | `postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd`; PostgreSQL **17.7 (Debian 17.7-3.pgdg12+1)**                                                       |
| Cluster          | **7700377417857826854**, independently matched through TCP and container-local sockets; not in recovery                                                                                |
| Exposure         | Exactly **127.0.0.1:5432**; no wider publication or recovery-service recreation                                                                                                        |
| Clients/activity | No competing SQL clients, unexpected running Docker services or matching application/worker host processes during target gates                                                         |
| Activation       | Privacy intake, storage/scanning/email/bootstrap providers disabled; credential gateways unconfigured                                                                                  |
| Original records | All 55 application-table fingerprints match accepted recovery evidence: one AuthRateLimit row, all other application tables empty                                                      |
| Before catalog   | Complete captured catalog matches Phase B: 303 validated constraints, 87 enabled user triggers, 616 enabled internal FK triggers, 180 valid/ready/live indexes and 64 public functions |
| History          | Twelve complete, unrolled-back records and all historical row fingerprints preserved; each SQL checksum matches unchanged on-disk migration files                                      |

Migration thirteen's SQL was read and matched the approved SHA-256:

`e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899`

No historical migration, comparator, application source, dependency, HBA, credential, privilege grant or recovery configuration was changed.

## New backup and actual restoration

A new PostgreSQL 17 custom-format backup was streamed from the current configured database, outside Git. Current-user ownership and directory 0700/file 0600 permissions were verified. Private locations and credentials are omitted.

- Length: **326,739 bytes**; PGDMP custom header verified.
- SHA-256: `8ea5507f0181a95f8f4954192dd9dd2a7c39230405558c0423b19887079b3c9e`.
- Complete archive listing: **56 table-data entries**, including the 55 application tables and migration history.
- Actual pg_restore completed with exit-on-error into an operation-owned database on a **separate disposable PostgreSQL 17.7 instance**, using a unique owned data volume and dynamically assigned loopback port. It never mounted the original volume. Owners and ACLs were restored without omitting privileges.
- Full captured catalog, all application-table fingerprints and complete migration records compared. Source remained unchanged during backup/restoration.

The only raw restored differences were exactly the existing five CHECK definitions:

1. Notification.notification_email_state
2. Notification.notification_inapp_state
3. OutboxEvent.outbox_status
4. StoredFile.file_type_allowlist
5. TaskCommentReport.cu013_comment_report_status

Only the existing exact-definition comparator was used. All remaining constraint metadata, column/collation details, functions, trigger enablement/definitions, internal FK semantics, valid indexes, role attributes, ownership and privileges matched. No new comparison exception, metadata exclusion or generic normalization was introduced. Physical OIDs and transient statistics remain outside the pre-existing logical snapshot design; the separate instance's cluster identity and owned database names differ by design.

## Restored and reference rehearsals

The unchanged migration was applied using Prisma Migrate Deploy to the actually restored database and to a separately created reference database. The reference received all thirteen versioned migrations from an empty database. Both passed checksum/status, Prisma-supported empty drift, repeated deployment no-op and Prisma 7.10.1 read-only PostgreSQL-adapter checks. Their complete captured schemas matched using only the existing five exact CHECK rules.

The restored upgrade preserved every original application-table fingerprint and all twelve complete migration rows. Existing catalog definitions and guards were retained. The exact additions were:

- One **PrivacyReviewRequest** table, ten columns, with Restrict subject/audit FKs.
- Five exact kind/status/version/digest/contract CHECKs, primary key, two FKs and one deferred constraint-trigger catalog record: **nine** additional pg_constraint rows.
- Four indexes: primary key, unique creation audit, subject/client-key uniqueness across kinds, and subject/UUID listing.
- Three pinned-search-path trigger functions and three enabled user triggers: INSERT state/time-origin guard, UPDATE/DELETE immutability guard, and initially deferred creation-audit consistency.
- Eight enabled internal FK triggers, including the four expected reverse enforcement triggers on User/AuditEvent.
- Database-owned `date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)` TIMESTAMPTZ(3) createdAt default; no original timestamp or existing default changed.

**28 additional direct write/adapter probes passed on the disposable reference database.** They covered valid native SQL and Prisma defaults, rejected kind/status/version/digest/contract/NULL/FK/past/future inputs, mismatched and foreign audit tuples, deferred-audit enforcement, duplicate subject keys/audit reuse, receipt UPDATE/DELETE and subject/audit deletion restrictions. Prisma omitted createdAt and matched the exact transaction-time floor. No guard was disabled and no clock was altered. These probes are additional rehearsal checks, not additions to the backend test count.

## Configured-local deployment and preservation

After every rehearsal prerequisite passed, the configured target's identity, current catalog/data/history, source files, no-client state and fresh backup checksum were reverified. **Only migration thirteen was pending and applied using Prisma Migrate Deploy.** No seed, db push, reset, restore over target, synthetic user or privacy receipt was executed on the configured database.

Post-deployment verification passed:

- **13/13 complete checksum-matched migration records**; original twelve records unchanged.
- All original application data unchanged; new PrivacyReviewRequest table empty.
- Exact rehearsed additive schema; **57 tables including history**, **312 validated constraints**, **90 enabled user triggers**, **624 enabled internal FK triggers**, **184 valid/ready/live indexes**, **67 public functions**.
- Existing guards, columns/defaults, functions, indexes, ownership/ACLs and other captured metadata preserved. Only the reviewed new-table/FK enforcement additions appeared.
- Migration status up to date; Prisma-supported drift empty; repeated deployment no-op.
- Read-only Prisma 7.10.1 adapter successfully queried existing models and all new request columns without enabling intake.

Privacy review remains disabled and fail closed on the configured development target. Migration deployment creates storage/guards only; it does not enable the four intake operations or authorize real-data processing.

## Regression and security verification

The migration and final validation completed. The initial failed regression remains recorded separately below; it is not counted as an accepted pass.

### Preserved first unrestricted run and invocation correction

The first unrestricted `npm run test:all` exited 1: **422 tests passed**, the privacy suite failed during initialization, **86 tests were skipped**, and Vitest reported one unhandled error. It is not an accepted 508-test pass. Its complete original log and stop record remain private and retained.

Cause: the operation's disposable runner inherited NODE_ENV development. The privacy runner intentionally enables its synthetic-only flag for its owned database; import-time AppModule environment validation correctly rejected that flag before the test's beforeAll could set NODE_ENV test. The guard worked as designed. Only the operation-local test invocation was corrected to launch the unchanged full suite with **NODE_ENV=test**, the separate disposable instance URL and intake initially disabled. The privacy runner still enables intake only for its own random test database. The configured development environment, fail-closed guard, test assertions, timeouts, application code and historical migrations were unchanged. The subsequent unrestricted run is recorded separately below.

### Dependency findings — historical ten retained; current audit nine

Fresh full `npm audit --json` exited 1 with **nine moderate affected development-tooling package entries**, zero high/critical; fresh `npm audit --omit=dev --json` exited 0 with **zero findings**. These are npm audit package entries, not nine independent root vulnerabilities or production certification. The unchanged historical ten-entry evidence remains in the stopped preflight report.

| Package                              | Installed version | Historical entry | Fresh audit                                                   |
| ------------------------------------ | ----------------- | ---------------- | ------------------------------------------------------------- |
| minimatch                            | 10.2.6            | Moderate         | Moderate                                                      |
| eslint                               | 10.13.0           | Moderate         | Moderate                                                      |
| typescript-eslint                    | 8.72.0            | Moderate         | Moderate                                                      |
| @eslint-community/eslint-utils       | 4.10.1            | Moderate         | Not listed in current result; no verified remediation claimed |
| @eslint/config-array                 | 0.23.5            | Moderate         | Moderate                                                      |
| @typescript-eslint/eslint-plugin     | 8.72.0            | Moderate         | Moderate                                                      |
| @typescript-eslint/parser            | 8.72.0            | Moderate         | Moderate                                                      |
| @typescript-eslint/type-utils        | 8.72.0            | Moderate         | Moderate                                                      |
| @typescript-eslint/typescript-estree | 8.72.0            | Moderate         | Moderate                                                      |
| @typescript-eslint/utils             | 8.72.0            | Moderate         | Moderate                                                      |

The current root advisory remains minimatch globparts amplification, [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), affected >=7.0.0 and <11.0.1. Risk is development/CI denial of service when vulnerable glob processing encounters relevant hostile inputs; deployed runtime dependencies have no reported finding in this audit. Exact exposure and mitigations still require review.

Current npm fix metadata proposes eslint **9.39.5** and typescript-eslint **8.36.0**, both downgrades from the approved pins, and marks them as breaking changes. Other entries say a fix is available without demonstrating a compatible pinned-tree solution. A patched transitive version or compatible upstream change needs engine/peer/range review and regression validation. No force fix, override, downgrade, install or lockfile change was performed. The disappearance of @eslint-community/eslint-utils from this refreshed audit does not close the historical issue; the reason for that audit-graph difference is not independently established here. Retain the toolchain security gate until reviewed remediation/exposure evidence resolves it.

### Final unrestricted regression and validation results

The corrected, unchanged **full unrestricted `npm run test:all` passed 508/508**, **zero failures, zero skips and zero unhandled error sections**. It ran against the separate owned disposable PostgreSQL instance, never the configured application database. Recorded command wall duration was approximately **217 seconds**, including build and migration checks. This is one fresh clean unrestricted run; the earlier failed invocation is preserved above rather than represented as a second pass.

| Test group                                        |  Passed |
| ------------------------------------------------- | ------: |
| Foundation/auth unit/contracts/catalog comparator |      82 |
| Connection/adapter integration                    |       1 |
| Customer authentication                           |      19 |
| Management authentication                         |      18 |
| Workspaces                                        |      22 |
| Plans/tasks                                       |      28 |
| Assistance                                        |      24 |
| Notifications                                     |      20 |
| Workspace chat                                    |      29 |
| Direct messages                                   |      30 |
| Secure files                                      |      64 |
| Domain integrity                                  |      25 |
| Discussions/moderation                            |      54 |
| Timestamp/default integrity                       |       6 |
| Privacy-review intake                             |      86 |
| **Total**                                         | **508** |

| Required command/check                                                   | Actual result                                                                          |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Prisma validate                                                          | PASS                                                                                   |
| Prisma generate                                                          | PASS, pinned 7.10.1                                                                    |
| Restored migration 13 and independent fresh reference deployment         | PASS                                                                                   |
| Restored/reference/configured status, supported drift, repeat deployment | PASS; up to date, no difference, no pending migrations                                 |
| SQL-only write/default/immutability/audit/FK probes                      | PASS, 28 additional rehearsal checks                                                   |
| Prisma read-only adapter                                                 | PASS on both disposable destinations and configured target                             |
| Full unrestricted test:all                                               | PASS, 508/508, zero failures/skips on corrected invocation                             |
| TypeScript typecheck and build                                           | PASS                                                                                   |
| ESLint and repository formatting                                         | PASS                                                                                   |
| OpenAPI/route/DTO/canonical contract checks                              | PASS, existing contract tests plus full openapi:validate                               |
| Socket.IO contract checks                                                | PASS                                                                                   |
| Full dependency audit                                                    | Executed, exit 1: nine moderate development entries; historical ten tracked separately |
| Production-only dependency audit                                         | PASS, zero findings                                                                    |
| Git whitespace                                                           | PASS; repeated after final documentation                                               |

No checks or assertions were disabled to obtain these results. Every original implementation file and historical report/migration remained checksum-protected. Regenerated client/build outputs are normal ignored artifacts; no business implementation change was made.

## Final target, custody and release status

After regression and static validation, fresh read-only target verification again matched all thirteen checksums, preserved the original twelve history rows and every original application fingerprint, and matched the approved post-deploy catalog exactly. PrivacyReviewRequest remains empty; no customer or staff identity, audit event, request, lifecycle state, session or provider was created/activated on the configured target by this operation. The original AuthRateLimit record remains intact. The accepted original recovery service is still running at 127.0.0.1:5432 with its recovery configuration unchanged and no competing SQL clients at final checks.

The operation-owned separate test container and uniquely labelled test volume were stopped/removed after success, removing only this operation's restored/reference and synthetic test databases. Ownership labels, exact volume/container names and absence of any original-volume mount were verified before cleanup. A final original-target comparison after cleanup passed. **All Phase A recovery copies and previous/new backups remain retained**, along with private logs, snapshots, original failed run, manifest and restoration evidence, outside Git under restrictive access. The original service/volume and Phase B configuration were not recreated or removed. No automatic cleanup of historical recovery artifacts is authorized here.

Local migration thirteen deployment is complete and ready for review. Production rollout/recovery, least-privilege runtime/worker/migration roles, legal purpose/notice/basis and field retention/disposal/access, security/abuse/log review, secret/KMS rotation/recovery, provider acceptance, operational supervision, backup/copy custody/disposition and frontend consumer acceptance remain open. Current production-only audit is not production approval. The historical clock/retry cause and original-container disappearance cause remain uncertain; no clock or Docker setting was changed.

Page checksums remain disabled and amcheck absent. Neither the fresh logical restore nor valid catalog/index state proves exhaustive physical heap/index-page integrity. Separate-instance role attributes/ACLs matched, but source global credentials were not restored/tested as a full disaster-recovery exercise. The development role retains its existing superuser privileges; they were not broadened or remediated in this migration.

Privacy intake stays disabled and fail closed outside approved synthetic test environments. No actual closure/deactivation/reactivation, dissolution/PERSONAL retirement, cancellation, staff privacy power, export, legal hold, retention/purge, provider, production, frontend or CU-BE-014A.2 work was performed. No further milestone is started by this completion.
