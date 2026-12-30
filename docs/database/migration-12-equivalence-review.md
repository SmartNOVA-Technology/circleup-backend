# Migration twelve — CHECK equivalence and controlled continuation

Evidence date: **2026-10-26**, America/Los_Angeles. The [original stopped preflight](local-migration-12-preflight.md) remains unchanged as historical evidence. Its specific restored-CHECK blocker is **resolved**. Migration twelve has been applied and verified on the positively identified local development database, with a successful unrestricted post-deployment regression run.

## Exact constraint and catalog findings

Constraint: `TaskCommentReport.cu013_comment_report_status`.

Original:

```sql
CHECK (status::text = ANY (ARRAY['OPEN'::character varying, 'CLOSED'::character varying]::text[]))
```

Restored:

```sql
CHECK (status::text = ANY (ARRAY['OPEN'::character varying::text, 'CLOSED'::character varying::text]))
```

Actual catalog inspection established the following for both forms:

- `status` is **character varying(32), NOT NULL**. The CHECK is validated, nondeferrable and initially immediate.
- Equality operator **OID 98**, text/text, invokes **texteq**, a strict immutable function. The complete scalar-array expression and variable binding match outside the reviewed array conversion.
- Both column and expression use collation **OID 100 (default), deterministic**, with matching restored/source database locale. No collation substitution was normalized away.
- The registered varchar-to-text cast is **implicit (`i`), binary (`b`)**. The original constructs varchar[] (OID 1015, element 1043) and binary-relabels elements into text[] (OID 1009, element 25). The restored form binary-relabels the same two varchar constants before constructing text[].
- The two encoded constants are byte-identical and ordered identically. After substituting the verified binary array subtree and accounting only for PostgreSQL's explicit/implicit relabel display marker, the entire stored expression tree matches. No other operator, Boolean branch, variable, cast function, typmod or collation change was accepted.

Exact `pg_get_constraintdef`, `pg_get_expr`, expression trees, operator/cast/collation metadata and behavior results are retained privately. The proof applies only to these two exact definitions and types; it is not permission to normalize arbitrary array conversions or char/bounded-varchar casts.

## Independent PostgreSQL behavior verification

The retained pre-migration archive was checksum-verified and restored to a uniquely owned local equivalence database. All probes ran there. [The reusable verifier](../../scripts/database/verify-comment-report-equivalence.mjs) checked actual PostgreSQL results and rolled back every probe write. Source and restored data, catalog and migration-history snapshots remained unchanged.

| Evidence                                          | Actual result                                                                                                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status matrix                                     | **374** distinct values; **2 TRUE, 371 FALSE, 1 NULL** in each expression; **zero mismatches**                                                                                  |
| Permitted values                                  | Exactly `OPEN` and `CLOSED`; all generated case variants, padding, tabs/newlines, Unicode/homoglyph/combining/zero-width forms and unsupported statuses rejected as appropriate |
| Independent nullable varchar(32) CHECK tables     | Both: **3 accepted, 368 CHECK rejections, 3 length rejections**                                                                                                                 |
| Actual unchanged restored TaskCommentReport table | **2 valid accepted**, **368 named cu013_comment_report_status rejections**, **1 NOT NULL rejection**, **3 length rejections**                                                   |
| Array edges                                       | **30 matched** comparisons, including NULL/empty arrays, NULL elements, mixed values, nondefault lower bounds and multidimensional arrays; dimensions also matched              |
| Embedded NUL                                      | **2 encoding rejections (22021)**; not classified as Boolean FALSE                                                                                                              |
| Integrity                                         | Actual CHECK/guards unchanged; complete fixture/probe transaction rolled back; all original rows/history preserved                                                              |

The matrix includes empty strings, every case permutation of OPEN/CLOSED, leading/trailing ASCII and Unicode whitespace, control characters, 31/32/33-character values, multibyte boundaries and overlength trailing-space assignments. The latter follow actual PostgreSQL varchar assignment behavior rather than a guessed length rule.

A NULL status produces SQL NULL in both predicates. PostgreSQL CHECK accepts a NULL predicate result: that is why the nullable probe tables accepted three values. The real column's NOT NULL independently rejects that input (23502); NULL was never treated as equivalent to FALSE. Invalid non-NULL values fail the named CHECK (23514), while incompatible lengths can fail earlier (22001). Real valid report writes used an active workspace, valid members/task/comment and current reported version, with foreign keys and guards active, then rolled back.

## Narrow permanent comparison correction

[The comparator](../../scripts/database/catalog-comparison.mjs) recognizes exactly the two full definitions above, and only for this table/constraint identity. Every other constraint property is preserved. The four prior exact exceptions (Notification email/in-app state, OutboxEvent status, StoredFile file allowlist) remain unchanged. Unknown differences still fail full-catalog comparison; there is no generic whitespace/cast normalization.

[Comparator regressions](../../test/catalog-comparison.test.js): **44 passed** (the original 19 plus 25 new cases). New cases cover the exact accepted pair and rejection of altered OPEN/CLOSED values, lowercase/additional statuses, operators/ANY/ALL, Boolean/NULL bypasses, bounded varchar/char/input casts, input/constant collations, formatting, constraint type/validation/deferral/extra metadata, table/name changes and unrelated constraints. The actual PostgreSQL CHECK was never edited, disabled, replaced or removed.

## Repeated preflight, backup and rehearsal

Target: explicit `NODE_ENV=development`, `localhost:5432/circleup`, role `circleup`; repository Compose project `circleup-backend`, service `postgres`, healthy pinned `postgres:17.7-bookworm`, expected volume `circleup-backend_postgres_data`, loopback-only port publication and local Docker Unix socket. The TCP server's cluster identifier matched the inspected container and was not in recovery. No staging/production target was involved.

The configured target was re-inspected read-only and matched the accepted preflight/eleven-migration baseline: **55 application tables**, one unchanged pre-existing security rate-limit row, no customer/business content, zero competing clients, validated constraints, enabled guards, valid/ready indexes and checksum-matched original migrations. Migration twelve still matched the accepted CU-BE-013B file and contained only the approved default correction. Environment/schema/migration/comparator hashes were guarded throughout the operation. Providers remained disabled.

The retained private backup's checksum and permissions were verified. An additional fresh custom-format backup was then created outside Git and verified: **326,598 bytes**, SHA-256, archive listing, ownership, directory 0700 and files 0600. All **56 table-data entries** were present. Private locations, credentials and operational secrets are omitted here. Both backups and original failure evidence remain retained privately.

The fresh archive was actually restored to another uniquely owned disposable database. All original data/history fingerprints matched, and the complete catalog matched under the five exact reviewed exceptions, with zero unexplained differences. Unchanged migration twelve was rehearsed using Prisma Migrate Deploy. A separate fresh twelve-migration database supplied an independent catalog reference.

Rehearsal verified:

- The only schema change was `TaskComment.createdAt`'s native default to `date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)`, retaining timestamptz(3).
- All original rows and eleven migration-record fingerprints were preserved; all twelve checksums matched.
- Constraints/FKs, indexes, functions, enabled triggers, ownership/ACL, enums and other catalog properties were unchanged.
- A rollback-only fixture exercised **30 native-default inserts and two Prisma creates**, all using the floored transaction anchor across repeated statements/delays. A genuinely future explicit timestamp was rejected by the unchanged insert guard.
- Migration status was up to date; Prisma-supported drift empty; repeat deployment a no-op; PostgreSQL driver-adapter/model reads passed. Probe writes were rolled back and restored snapshots matched afterward.

## Conditional deployment and final target checks

Immediately before deployment, identity/provenance, source data/catalog/history, absence of competing clients, backup checksum, accepted migration files and unchanged rehearsal state were reverified. Only after every gate passed was unchanged migration `20261026000100_comment_timestamp_default` applied using **Prisma Migrate Deploy**.

The configured local database now has **twelve applied checksum-matched migrations**. The original eleven migration records and all pre-existing data are unchanged. The sole schema delta is the reviewed timestamp default; guards, constraints and indexes remain enabled/unchanged and the catalog matches the restored/fresh rehearsal. Status is up to date, supported drift is empty, repeat deployment is a no-op, and read-only Prisma 7.10.1 adapter access passed.

No test fixture was written to the configured database. No reset, db push, historical migration edit, guard disabling, clock/configuration adjustment, provider activation or production operation occurred. CU-BE-014, frontend, calling and unrelated functionality were not started.

## Post-deployment validation

The full unrestricted `npm run test:all` passed **422 tests, zero failures, zero skips**, across all fourteen suite selections. This preserves the prior 397 tests and adds 25 comparator cases. The complete command, including build and disposable migration checks, took **270.167 monotonic seconds**. All eight previously restored chat/DM boundary cases executed. No timeout, assertion or guard was weakened.

| Suite                                      | Passed |
| ------------------------------------------ | -----: |
| Unit/contracts/comparator                  |     82 |
| PostgreSQL adapter                         |      1 |
| Customer authentication                    |     19 |
| Management authentication                  |     18 |
| Workspaces                                 |     22 |
| Plans/tasks                                |     28 |
| Assistance                                 |     24 |
| Notifications                              |     20 |
| Workspace chat                             |     29 |
| Direct messages                            |     30 |
| Secure files                               |     64 |
| Domain integrity                           |     25 |
| Discussions/moderation                     |     54 |
| Timestamp/default/eleven-to-twelve upgrade |      6 |
| Total                                      |    422 |

Prisma validate/generate (7.10.1), build (including full-suite/OpenAPI builds), TypeScript, ESLint, OpenAPI/registration and Socket.IO contracts passed. The retry boundary recorded **158.112 ms** monotonically: fixture 70.826, recovered request 37.969 and exhaustion 49.317 ms. It did not reproduce the historical timeout; this is not proof of its original cause. There were no new failed or skipped automated cases in this continuation.

After all commands, final source data/history fingerprints and catalog matched the immediate post-deployment snapshot, all twelve checksums matched and the backup checksum remained valid. The two rehearsal databases and the equivalence database were removed under exact ownership/name guards; all private backups, catalog trees, verification output and logs were retained. Only disposable databases received write-heavy fixtures. Repository-wide Prettier formatting and Git whitespace checks passed after the documentation update.

Files changed in this continuation: `scripts/database/catalog-comparison.mjs`, new `scripts/database/verify-comment-report-equivalence.mjs`, `test/catalog-comparison.test.js`, this report, `docs/database/migrations.md`, and `docs/governance/BACKEND-EXIT-GATES.md`. No application feature, Prisma schema or migration file was changed; the accepted migration was deployed unchanged.

## Remaining gates

This closes the local restored-CHECK/default-migration blocker only. Historical clock skew/retry-delay mechanisms and administrator-only NTP configuration remain unproven; successful current tests do not claim a system-clock repair or continuous synchronization guarantee. Production migration/rollback, backup recovery/disposal drills, runtime/worker/migration privilege separation, secret custody/KMS/rotation, approved retention/erasure/legal holds, reviewer operations, external-provider approval and operational release gates remain open. Future CU-BE-014 work requires its own review/instructions.
