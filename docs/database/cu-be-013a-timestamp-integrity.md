# CU-BE-013A — Timestamp integrity stabilization

Evidence date: **2026-10-26** (America/Los_Angeles). Status: **partial stabilization; review required, not a clean full regression pass**. No CU-BE-014 work was started.

## Scope and preserved evidence

Read the [migration-eleven equivalence report](migration-11-equivalence-review.md), [exit gates](../governance/BACKEND-EXIT-GATES.md), current timestamp mappings, completion/discussion/chat guards, application database-time reads, transaction retries and affected fixtures. Original failed workspace/plans runs, timing diagnostics, migration evidence and backups remain private and unchanged. New raw measurements, reproductions and validation logs are retained privately; this report contains no credentials or private backup locations.

The configured development database was inspected read-only. No application-database migration, reset, restore, fixture write or configuration change was performed. All write experiments and regression suites used operation-owned disposable PostgreSQL databases. No trigger was disabled, no historical migration was edited and no system clock, Docker configuration or persistent PostgreSQL setting was changed.

## Findings and classification

| Class             | Evidence                                                                                                                                                                                                                  | Conclusion                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment       | Previous completion failures observed database time approximately 42.17 seconds behind Node; subsequent prior samples bounded lag around 0.83–0.92 seconds. Current samples below do not reproduce those offsets.         | Historical transient skew is real evidence, but its origin (host/VM suspension, synchronization or another mechanism) is **not established**. Migration eleven must not be blamed without evidence.                                                        |
| Database          | `TaskComment.createdAt` is `timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP`; the unchanged insert guard rejects any `createdAt > clock_timestamp()`. Native defaults failed reproducibly on a disposable database. | Nearest-millisecond rounding can put a stored default ahead of the guard's microsecond clock. This is a confirmed, independent precision hazard requiring a reviewed additive fix.                                                                         |
| Test fixture      | An intercepted Prisma INSERT bound `createdAt` as a parameter when it was omitted from `taskComment.create`; it did not use the server default in that experiment.                                                        | The original workspace fixture failure cannot conclusively be assigned to native-default rounding. A client-bound timestamp can also fail the future-time check during host/database skew. Explicit database-derived fixture time removes that assumption. |
| Test assertion    | Completion assertions compared a database-owned timestamp with Node `Date.now()` and an arbitrary 5 ms allowance.                                                                                                         | These assertions used different clock authorities. They now compare against database timestamps at the actual storage precision, with no allowance.                                                                                                        |
| Application       | Completion timestamps are assigned by the existing SQL guard; discussion creation already supplies database time. Completion/reopening/history protections remain unchanged.                                              | No application-code defect requiring a production behavior change was demonstrated.                                                                                                                                                                        |
| Performance       | The historical retry test exceeded its 5,000 ms timeout, reported at 13,915 ms. Current focused and aggregate runs pass unchanged; an additional JSON-reported run measured the retry case at 118.55 ms.                  | The original delay is **not reproduced and not explained**. There is no evidence supporting a timeout increase or retry-policy change. Current success does not prove the historical cause was fixed.                                                      |
| Boundary coverage | Eight existing chat/DM cases backdate messages by disabling `chat_message_epoch`.                                                                                                                                         | They cannot execute under this operation's no-disabled-guards requirement. They were explicitly skipped, remain a coverage blocker and need guard-preserving fixture redesign.                                                                             |

## Clock measurements

Two separate rounds each collected 12 samples, approximately one second apart, before and after regression activity. PostgreSQL `clock_timestamp()` was bracketed by Node wall timestamps and `performance.now()` round-trip measurements. Native macOS time was read through `Time::HiRes`; container `date` sampled the Docker Desktop VM's kernel clock. Process startup, Docker execution, scheduling and query latency are included in the bounds rather than mislabeled as clock drift.

| Probe                                                        | First round            | Second round           |
| ------------------------------------------------------------ | ---------------------- | ---------------------- |
| PostgreSQL lag relative to Node: aggregate bracketing bounds | −9.005 to +6.275 ms    | −5.776 to +2.938 ms    |
| PostgreSQL monotonic round trip                              | 1.302–10.655 ms        | 1.213–7.195 ms         |
| Docker VM lag: aggregate bracketing bounds                   | −141.356 to +11.195 ms | −102.833 to +13.744 ms |
| Docker execution round trip                                  | 63.429–151.333 ms      | 63.895–112.497 ms      |
| Native host relative to Node: aggregate bounds               | −25.351 to +1.094 ms   | −45.235 to +1.765 ms   |
| Consecutive Node wall elapsed minus monotonic elapsed        | −0.805 to +0.193 ms    | −0.602 to +0.724 ms    |

Every PostgreSQL and Docker bracket includes zero. Native-host brackets are consistent with the additional 1 ms quantization of `Date.now()`; their occasional sub-millisecond exclusion of zero is not proof of skew. No wall-clock step was observed during either sampling round. These are finite observation windows, not continuous monitoring or proof of future synchronization.

macOS `timed` was running. The commands to inspect configured network-time synchronization and its server require administrator privileges and could not establish the NTP configuration. No privilege/configuration adjustment was attempted. Container time represents the VM kernel clock; no independent VM synchronization daemon status was established. Current evidence does not justify changing clocks or settings.

PostgreSQL uses `Etc/UTC`; Node reports `America/Los_Angeles`. Stored `timestamptz` values and ISO/epoch comparisons represent instants; display zones do not explain a 42-second offset. PostgreSQL [transaction, statement and wall clocks](https://www.postgresql.org/docs/17/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT) have different anchors: `CURRENT_TIMESTAMP` is fixed for a transaction, while `clock_timestamp()` advances during it. A disposable 25 ms sleep probe left transaction time unchanged while statement/wall readings advanced approximately 27.63/27.42 ms. [Fractional timestamp precision](https://www.postgresql.org/docs/17/datatype-datetime.html) must also be distinguished from JavaScript's millisecond Date representation.

## Independent precision reproduction

A fresh operation-owned database received the unchanged eleven migrations. A temporary table copied `TaskComment` defaults/constraints and attached the actual, unchanged `public.cu013_comment_guard()` insert trigger. The temporary table intentionally lacked application foreign keys to isolate this timing predicate; this is not a change to any real table or a proof of complete application authorization.

The final run used 300 separate insert statements per group:

| Timestamp source                                                     | Accepted | Rejected by initial-discussion-state guard |
| -------------------------------------------------------------------- | -------: | -----------------------------------------: |
| Existing native default (`CURRENT_TIMESTAMP`, stored at precision 3) |      172 |                                        128 |
| Explicit `date_trunc('milliseconds', clock_timestamp())`             |      300 |                                          0 |
| Candidate `date_trunc('milliseconds', CURRENT_TIMESTAMP)`            |      300 |                                          0 |

A genuinely future timestamp (+1 second) was still rejected by the unchanged guard. No rows were inserted into the real `TaskComment` table; that table remained empty in the probe database. No actual integrity guard was edited or disabled. Rejection counts vary with execution timing; these are observed results, not an expected fixed ratio or permission to retry invalid writes.

The Prisma adapter trace independently showed `createdAt` as a bound INSERT parameter. That diagnostic insert failed with the expected foreign-key error (`P2003`) and persisted no row. This prevents conflating Prisma's omitted-field handling with the native SQL-default experiment.

## Safe corrections made

- [Workspace fixture](../../test/workspaces.e2e.test.js): explicitly read millisecond-floored PostgreSQL wall time for the comment fixture, matching the existing API's database-time provenance. The unchanged guard still validates it.
- [Plans/tasks assertions](../../test/plans-tasks.e2e.test.js): bracket completion with `clock_timestamp()::timestamptz(3)` reads from the same server. Compare inclusively at storage precision; remove the Node-clock/5 ms assumption.
- [Domain integrity fixture](../../test/domain.integration.test.js): explicitly floor database time for comment inserts so a cross-workspace FK assertion tests its intended constraint instead of intermittently failing an unrelated timestamp predicate.
- This report and the [Backend Exit-Gate Register](../governance/BACKEND-EXIT-GATES.md) record the evidence and remaining blockers.

No application source, Prisma schema, migration, trigger, business policy or test timeout was changed. No completion history was rewritten. Existing SQL guards still own task completion timestamps, prevent manual timestamp mutation, clear timestamps on reopening and preserve BR-MEMBER-001 historical assignments/completion state. Workspace departure/status/archived/deleted-task cases, task lifecycle cases and moderation cases passed with those guards active.

## Proposed additive change — review required, NOT implemented

The narrow candidate is a new migration after migration eleven:

```sql
BEGIN;
ALTER TABLE "TaskComment"
  ALTER COLUMN "createdAt"
  SET DEFAULT date_trunc('milliseconds', CURRENT_TIMESTAMP);
COMMIT;
```

The matching Prisma default would become `@default(dbgenerated("date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)"))`, retaining `@db.Timestamptz(3)`; exact introspected rendering must be verified during the approved migration rehearsal.

This retains the existing transaction-time anchor while flooring to storage precision. It changes only future native-default inserts, modifies no existing row and adds no future-time allowance. The insert guard, immutable creation time, strict 15-minute editing deadline, version/revision checks and audit rules remain unchanged. It does not solve external clock skew or change Prisma's client-bound omitted-field behavior. API creation already supplies database time. All other writers must continue using the authoritative database time where guards demand it.

Before implementation: review this proposal, then validate schema/default compatibility, exact boundary behavior, future-write rejection, unchanged historical rows and supported drift in a disposable migration rehearsal. Applying any later migration to the configured application database still needs separate inspection, private backup and restore rehearsal authorization. **No migration file or schema edit implementing this proposal exists in this ticket.**

## Executed checks and remaining gates

The guarded aggregate executed all suite selections, retaining the existing guards: **383 passed, zero failed, eight skipped (391 selected)**. This is not an unrestricted `npm run test:all` success.

| Suite                             | Result               |
| --------------------------------- | -------------------- |
| Unit/contracts/catalog comparison | 57 passed            |
| PostgreSQL adapter                | 1 passed             |
| Customer authentication           | 19 passed            |
| Management authentication         | 18 passed            |
| Workspaces                        | 22 passed            |
| Plans/tasks                       | 28 passed            |
| Assistance                        | 24 passed            |
| Notifications                     | 20 passed            |
| Workspace chat                    | 24 passed, 5 skipped |
| Direct messages                   | 27 passed, 3 skipped |
| Secure files                      | 64 passed            |
| Domain integrity                  | 25 passed            |
| Discussions/moderation            | 54 passed            |

Workspace and plans/tasks also passed separate focused runs (22/22 and 28/28); a final plans/tasks run with JSON timing output passed 28/28 after removing temporary diagnostic instrumentation. The eight skipped cases comprise RECENT_30_DAYS aged history (one), workspace edit boundary (three), the composite SQL epoch/admission/context/time case (one), and DM edit boundary (three). Their existing fixture helpers disable a trigger, so the relevant timestamp-boundary requirement remains **BLOCKED**, not satisfied by the other passing tests. New moderation timestamp-boundary coverage executed within its 54-case suite. A future fixture redesign should separate application deadline/history policy tests from direct probes of unchanged SQL guard functions; it must retain end-to-end authorization coverage and must never backdate production tables by disabling guards.

Prisma validate/generate (pinned 7.10.1), build, TypeScript typecheck, ESLint, all OpenAPI/registration checks and the Socket contract catalog passed. Configured-database migration status reports all eleven migrations up to date; Prisma-supported drift reports **no difference**. Every disposable suite also validated migration status/drift and repeated deployment with no pending migrations. No deployment was run against the configured application database in this ticket.

Read-only before/after catalog and per-table data fingerprints matched, including migration-row fingerprints and all eleven local-file checksums. They also matched the prior migration operation's final verified snapshot. The configured target remains at 55 application tables with its original data and unchanged SQL guards. Prisma-supported drift alone is not evidence of trigger equivalence; catalog/function/trigger comparison and the active-guard tests provide the separate SQL evidence.

Repository-wide Prettier formatting and `git diff --check` passed after the documentation update.

## Recommendation

**Do not begin CU-BE-014 yet.** Review the additive default proposal, close the eight guard-preserving boundary-test gaps, and investigate or explicitly resolve the historical clock/retry instability before claiming regression stabilization. No environment adjustment is currently proposed. Production migration/rollback, backup recovery, runtime privilege separation, secrets, retention/erasure, external providers and operational release gates remain open; local test results do not close them.
