# CU-BE-013B — Timestamp default and full regression recovery

Evidence date: **2026-10-26**, America/Los_Angeles. Scope: timestamp correction, guard-preserving boundary coverage and regression recovery only. No CU-BE-014 work was started.

## Root cause and limits of the findings

The [CU-BE-013A investigation](cu-be-013a-timestamp-integrity.md) independently demonstrated two timestamp hazards: native `CURRENT_TIMESTAMP` values can round upward on storage at precision 3 and fail the microsecond future-time guard; Prisma's earlier `@default(now())` mapping supplied a client-bound creation timestamp when omitted, which can conflict with a database clock that is behind the host. The original workspace rejection cannot conclusively be assigned to only one mechanism. The original completion assertions also incorrectly compared different clock authorities with a 5 ms allowance; those assertions were already corrected in CU-BE-013A and remain unchanged here.

The previous ~42.17-second skew, subsequent ~0.83–0.92-second lag and 13,915 ms retry-test delay remain historical observations whose environmental mechanism is **not established**. Original failed-run evidence and backups remain unchanged and private. Current finite clock samples and successful repeat tests are evidence of current stability, not proof that the historical cause was identified or repaired. No clock, Docker, NTP or persistent PostgreSQL configuration adjustment was made. The earlier administrator-only NTP configuration check remains unverified.

## Migration twelve and compatibility review

[20261026000100_comment_timestamp_default](../../prisma/migrations/20261026000100_comment_timestamp_default/migration.sql) changes only this default:

```sql
ALTER TABLE "TaskComment"
  ALTER COLUMN "createdAt"
  SET DEFAULT date_trunc('milliseconds', CURRENT_TIMESTAMP);
```

The Prisma field retains `@db.Timestamptz(3)` and uses `@default(dbgenerated("date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)"))`. Before creating the migration, a disposable eleven-migration database exercised the candidate ALTER and Prisma schema: Prisma 7.10.1 validated it, PostgreSQL reported `timestamp(3) with time zone`, supported drift was empty and the original guard definition was unchanged. No compatibility concern was found.

The floor removes nearest-millisecond upward rounding while preserving `CURRENT_TIMESTAMP`'s transaction-time anchor. Repeated native inserts and omitted-field Prisma creates separated by a deliberate 25 ms delay retain the same floored transaction timestamp. Prisma's new dbgenerated mapping therefore uses the native default rather than supplying a client-time default. API paths that explicitly provide database time retain their existing behavior.

The migration changes no row or historical timestamp, adds no future-time grace, and leaves all insert/edit/version/revision guards intact. A genuinely future explicit `createdAt` (+1 second) still raises `23514: invalid initial discussion state`. Long transactions retain the existing transaction-time semantics; this change does not replace their anchor with statement/wall time or excuse a clock moving backward.

Six new PostgreSQL tests verify the actual column/default and enabled guards; 300 actual native-default inserts with valid active task/workspace/user FKs; repeated native/Prisma statements; future rejection; retained legacy comment time and all twelve migration checksums; and 10,000 microsecond positions (zero floor-ahead results versus 5,000 upward precision-3 roundings).

Fresh deployment is covered by the adapter/domain suites. The dedicated eleven-to-twelve rehearsal snapshots every existing application row and all eleven historical migration records before deployment. After deployment it checks exact row fingerprints, migration records, functions, triggers, constraint metadata and indexes. All are unchanged; only the new migration record and approved default are added. Status/drift checks and repeated deployment run through the ordinary disposable runner.

## Eight restored boundary tests

The two trigger-disabling `age()` helpers have been removed. There are no `DISABLE TRIGGER` / `ENABLE TRIGGER` statements in the test or database-runner sources.

[MessagePolicyClock](../../src/modules/chat/policy-clock.ts) returns the original database instant in production. It accepts no environment variable, request field, header or runtime override. Nest testing modules override only this policy-evaluation dependency. Authentication/session clocks, persisted edit/audit timestamps, PostgreSQL clocks and SQL guards retain real time. The ordinary production policy behavior is unchanged.

The following original cases now execute without exclusion:

| Original coverage                                          | Guard-preserving design                                                                                                                                                                                                                                                                                                               | Result |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Workspace RECENT_30_DAYS history                           | Keep real message/epoch/admission records; evaluate production history predicates at controlled policy instants. Assert REST access and Socket.IO recovery before expiry, forbidden recovery/read after expiry, and hidden REST reads, reactions, replies, read cursors and unread counts. Existing exact 30-day query checks remain. | Passed |
| Workspace edit just before deadline                        | Evaluate at stored creation time + 899,999 ms; REST edit must succeed, persist version 2 and one revision.                                                                                                                                                                                                                            | Passed |
| Workspace edit exactly at deadline                         | Evaluate at +900,000 ms; REST must return 409 with unchanged version/revision count.                                                                                                                                                                                                                                                  | Passed |
| Workspace edit just after deadline                         | Evaluate at +900,001 ms; REST must return 409 with unchanged version/revision count.                                                                                                                                                                                                                                                  | Passed |
| Composite workspace SQL epoch/admission/context/time guard | Keep actual public-table invalid writes for immutable epoch/admission/creation/context evidence; independently reject late editing through the unchanged PostgreSQL deadline function.                                                                                                                                                | Passed |
| DM edit just before deadline                               | +899,999 ms, REST succeeds with version/revision proof.                                                                                                                                                                                                                                                                               | Passed |
| DM edit exactly at deadline                                | +900,000 ms, REST returns 409 without mutation.                                                                                                                                                                                                                                                                                       | Passed |
| DM edit just after deadline                                | +900,001 ms, REST returns 409 without mutation.                                                                                                                                                                                                                                                                                       | Passed |

[Independent SQL probes](../../test/message-deadline-probe.js) attach the actual unchanged workspace/DM guard functions to temporary row clones in an operation-owned disposable database. Real conversation/participant/block context is still read by the DM guard. At/beyond the deadline the actual function rejects with the specific deadline error; an in-window SQL update succeeds. Probe fixtures are constructed before attaching these new temporary-table triggers; no existing trigger is removed or disabled. Public messages retain their actual timestamps and enabled registered guards. The live guard uses its actual write-time clock, independently of controlled application policy time. These isolated function probes complement, rather than replace, the public-table FK/epoch/admission/context checks and REST/Socket.IO authorization tests.

Exact adjacent-millisecond application cases are deterministic. SQL at-deadline probes start from a millisecond-floored database instant minus 15 minutes, so real execution is at or beyond the boundary. In-window SQL probes use the original 899-second case; no timing tolerance is added to the acceptance rule. They do not claim execution at a controllable microsecond equality inside `clock_timestamp()`.

Policy-epoch changes, admission/rejoin behavior, revocation, private-DM consent/blocking, customer/staff separation and realtime REST/socket parity continue to run in the unrestricted suites. No business-rule document, API DTO or contract was changed.

## Execution results

**Two unrestricted `npm run test:all` runs each passed 397 tests, with zero failures and zero skips.** Both included every original suite, all eight restored boundary cases and all six new timestamp/upgrade cases. The second complete command took **246.010 seconds**, measured monotonically including build and migration checks. Whole-command monotonic duration was not captured for the first run.

| Suite                                          | Tests passed per completed full run |
| ---------------------------------------------- | ----------------------------------: |
| Unit/contracts/catalog comparison              |                                  57 |
| PostgreSQL adapter                             |                                   1 |
| Customer authentication                        |                                  19 |
| Management authentication                      |                                  18 |
| Workspace                                      |                                  22 |
| Plans/tasks                                    |                                  28 |
| Assistance                                     |                                  24 |
| Notifications                                  |                                  20 |
| Workspace chat                                 |                                  29 |
| Direct messages                                |                                  30 |
| Secure files                                   |                                  64 |
| Domain integrity                               |                                  25 |
| Discussions/moderation                         |                                  54 |
| Timestamp/default and eleven-to-twelve upgrade |                                   6 |
| Total                                          |                                 397 |

Focused unrestricted chat and DM runs passed 29/29 and 30/30. Initial new upgrade-fixture runs failed because an old unversioned report was seeded after its schema had introduced stricter reporting rules, and because comment-write probes targeted an archived plan. The fixtures now seed the legacy unversioned report only at schema ten and create a separate active plan/task for new writes. A runner assertion initially compared the pre-upgrade fixture snapshot after later test-created rows existed; it now performs that comparison immediately after the upgrade. These diagnostic failures and their logs are retained. Guards correctly rejected the invalid fixtures and were not relaxed.

Prisma format/validate/generate, build, TypeScript, ESLint, OpenAPI/registration, Socket.IO contract validation and database-document generation passed. Dependency audit reported **zero vulnerabilities**. Repository-wide Prettier formatting and Git whitespace checks passed after the final report update.

## Clock and retry measurements

Three rounds of 12 samples (36 total), taken before, between and after the full runs, found the following aggregate bounds. Each PostgreSQL and Docker sample bracket included zero offset; native-host brackets were consistent with zero after accounting for Node Date.now()'s 1 ms quantization. These are finite observation windows, not continuous synchronization monitoring.

| Measurement (milliseconds)                       | Before            | Between            | After              |
| ------------------------------------------------ | ----------------- | ------------------ | ------------------ |
| PostgreSQL lag bounds                            | −4.571 to +2.429  | −13.609 to +10.965 | −4.976 to +1.868   |
| PostgreSQL monotonic round trip                  | 1.848–6.432       | 2.070–16.291       | 2.205–6.014        |
| Docker VM lag bounds                             | −82.240 to +9.784 | −88.031 to +13.757 | −73.071 to +10.888 |
| Docker execution round trip                      | 64.028–91.203     | 67.387–97.762      | 68.448–83.132      |
| Native-host/Node aggregate bounds                | −27.580 to +1.298 | −20.730 to +4.431  | −24.670 to +0.926  |
| Consecutive wall elapsed minus monotonic elapsed | −0.812 to +0.380  | −0.497 to +0.561   | −0.766 to +0.882   |

No wall-clock step was observed in those windows. PostgreSQL remained Etc/UTC and Node America/Los_Angeles; instant-based comparisons do not depend on display timezone.

| Retry case phase, monotonic milliseconds           | First full run | Second full run |
| -------------------------------------------------- | -------------: | --------------: |
| Fixture setup                                      |         41.488 |          43.600 |
| Recoverable failed attempt plus successful request |         27.037 |          32.648 |
| Three-attempt exhaustion                           |         36.763 |          41.823 |
| Total                                              |        105.288 |         118.071 |

The total varied by 12.783 ms; neither run reproduced the historical delay. Reported Vitest stage durations also varied: plans/tasks 5.76/8.29 seconds, workspace chat 12.80/10.06, DM 9.83/9.73, and files 43.29/39.58. Stage totals include multiple cases/import/setup and are not individual timeout violations. No causal attribution to scheduling, I/O or clocks is established from these variations. Latency-bracketed PostgreSQL/native-host/Docker samples use Node `performance.now()` for elapsed time, preserving the distinction between clock offset, process startup, scheduling and query latency. The monotonic retry instrumentation records fixture setup, recovered request, exhaustion and total durations. No test timeout or retry policy was changed; the existing two-attempt recovery and three-attempt exhaustion assertions remain.

## Configured development database and release gates

**Migration twelve was NOT deployed to the configured `circleup` database.** Read-only identity/catalog/data checks confirm it remains at eleven checksum-matched migrations with unchanged rows, SQL guards and schema. Configured `prisma migrate status` returns its expected pending-migration status (exit 1); supported drift is exactly the one reviewed default ALTER. Empty drift and up-to-date status apply to disposable migrated databases, not to this intentionally unchanged configured target.

Migration twelve is ready for the separately approved inspection, fresh private backup, restoration rehearsal and controlled deployment procedure. No db push, reset, restored production data, integrity-guard disabling, external-provider activation or unrelated functionality occurred.

Recommend accepting the code/test recovery after review and performing that controlled local migration next, before beginning CU-BE-014 integration against the configured database. Historical environmental timing remains an explicitly unproven mechanism, with current stability assessed through repeated tests rather than a claimed system fix. Production migration/rollback, backup recovery, runtime privilege separation, secret custody/rotation, retention/erasure, external storage/scanner approval and operational release gates remain open.

## Files changed for CU-BE-013B

- `prisma/schema.prisma`; new migration `prisma/migrations/20261026000100_comment_timestamp_default/migration.sql`.
- `src/modules/chat/policy-clock.ts`, `chat.module.ts`, `chat.service.ts`; `src/modules/direct-messages/dm.service.ts`.
- `test/chat.e2e.test.js`, `dm.e2e.test.js`, `message-deadline-probe.js`, `timestamps.e2e.test.js`, `plans-tasks.e2e.test.js`; migration-count expectations in `files.e2e.test.js` and `moderation.e2e.test.js`.
- `scripts/database/timestamp-upgrade.mjs`, `prepare-legacy.mjs`, `run-domain-tests.mjs`, `run-all-tests.mjs`.
- This report, `docs/database/migrations.md`, `integrity.md`, generated schema/ERD/PII documentation, and `docs/governance/BACKEND-EXIT-GATES.md`. No model/PII classification was added or changed.
