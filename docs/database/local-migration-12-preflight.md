# Controlled local migration twelve — stopped preflight

Evidence date: **2026-10-26**, America/Los_Angeles. Outcome: **STOPPED at restored-catalog equivalence; migration twelve NOT applied.** No CU-BE-014 or frontend work was started.

Read the [Backend Exit-Gate Register](../governance/BACKEND-EXIT-GATES.md), [CU-BE-013B completion report](cu-be-013b-timestamp-recovery.md), reviewed migration twelve, existing migration history and catalog-comparison rules. The user's conditional-deployment instruction requires every preflight/rehearsal prerequisite to pass. This operation did not waive the failed prerequisite.

## Target identification and read-only inspection

- `NODE_ENV=development`; host `localhost:5432`, database `circleup`, role `circleup`.
- Repository Compose project `circleup-backend`, service `postgres`, healthy pinned image `postgres:17.7-bookworm`, volume `circleup-backend_postgres_data` mounted at the expected PostgreSQL data location.
- Local Docker Unix socket; PostgreSQL publication restricted to `127.0.0.1:5432`. The TCP-connected server's cluster identifier matched the inspected Compose container, with PostgreSQL 17.7 and no recovery mode. This positively identified the intended local development database, not staging/production.
- All eleven applied migration files/checksums matched. Migration twelve's checksum matched the accepted CU-BE-013B evidence; its SQL is only the approved transactional `TaskComment.createdAt` default ALTER.
- 55 application tables; one unchanged pre-existing AuthRateLimit security row, no customer/business content. All constraints validated, all user triggers enabled, all indexes valid/ready and no competing database client connections.
- Original per-table data fingerprints, migration-row fingerprints and full catalog matched the final accepted CU-BE-013B snapshot. External storage/scanning/email/bootstrap providers remained disabled.

No configured-database fixture, migration, reset, restore or application-data write occurred.

## Fresh private backup and actual restoration

A fresh PostgreSQL custom-format archive was created outside Git using the container's matching PostgreSQL tooling. Size: **326,598 bytes**. SHA-256, archive listing, ownership and permissions were verified: private directory 0700, files 0600. All **56 table-data entries** were present, including the eleven-row migration history and all 55 application tables. Private paths, credentials and operational secrets are deliberately omitted.

The archive was actually restored with error-on-failure into a uniquely owned disposable local database. Every original application-data fingerprint and all eleven migration-history fingerprints matched the source. Restoration succeeded; the archive checksum was reverified after investigation. This is local development restoration evidence, not certification of production recovery.

The full restored catalog then failed the strict equivalence gate. Four differences matched the previously reviewed exact exceptions; a fifth did not. Read-only diagnostics retained exact constraint definitions, PostgreSQL expressions/trees, column type and constraint metadata privately. The operation-owned restored database was removed after evidence capture; the verified archive and logs remain private for a subsequent review/rehearsal.

## Exact unresolved CHECK rendering

Constraint: `TaskCommentReport.cu013_comment_report_status`.

Source definition:

```sql
CHECK (status::text = ANY (ARRAY['OPEN'::character varying, 'CLOSED'::character varying]::text[]))
```

Restored definition:

```sql
CHECK (status::text = ANY (ARRAY['OPEN'::character varying::text, 'CLOSED'::character varying::text]))
```

The status column is **character varying(32), NOT NULL**. Both constraints are validated, nondeferrable and initially immediate. The difference is an outer varchar-array-to-text-array conversion versus per-element casts. Although it resembles earlier dump/restore rendering differences, **semantic equivalence has not been independently established for this exact constraint in this operation**. No Boolean/NULL behavior or invalid-write equivalence is claimed based on appearance.

The existing four exceptions remain unchanged: Notification email state, Notification in-app state, OutboxEvent status and StoredFile file-type allowlist. No generic cast normalization, skipped constraint check or fifth exception was added. No actual constraint was edited, dropped, disabled or weakened. Migration twelve did not cause this difference: it was observed immediately after restoring the eleven-migration backup, before any rehearsal deployment.

Required next step: a focused read-only expression/type/operator review and independent disposable PostgreSQL verification of this exact status CHECK, including TRUE/FALSE/NULL semantics, accepted/rejected writes and negative comparator regressions. Only a justified narrow comparison correction may permit repeating the controlled migration procedure; recheck the target and refresh the backup if anything changes. This report does not approve that equivalence or authorize bypassing the gate.

## Actual check results

| Check                                                                                | Result                                                          |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Intended local development identity/Compose/cluster                                  | Passed                                                          |
| Read-only schema/data/active-client/guard inspection                                 | Passed                                                          |
| Eleven migration checksums and accepted migration-twelve SQL/hash                    | Passed                                                          |
| Fresh private archive, listing, SHA-256 and permissions                              | Passed                                                          |
| Actual restoration and original data/history fingerprints                            | Passed                                                          |
| Restored full-catalog equivalence                                                    | **Failed: new unreviewed status CHECK rendering**               |
| Migration-twelve restored rehearsal and fresh reference deployment                   | **Not executed: prerequisite failed**                           |
| Native-default/Prisma-create/future-rejection write probes                           | **Not executed: rehearsal gate closed**                         |
| Configured migration-twelve deployment                                               | **Not applied**                                                 |
| Post-deployment status/empty drift/no-op/adapter verification                        | **Not executed: no deployment**                                 |
| Full unrestricted regression, Prisma validate/build/typecheck/lint/OpenAPI/Socket.IO | **Not run in this stopped operation**                           |
| Final configured read-only status/schema/data/history verification                   | Passed; eleven unchanged, only migration twelve pending         |
| Documentation formatting and Git whitespace                                          | Passed: updated-document Prettier checks and `git diff --check` |

A guarded rehearsal command was attempted after the restore failure and rejected immediately because verified restoration was absent; it performed no migration. Diagnostic logs retain both the original catalog failure and that guard rejection.

Read-only Prisma `migrate status` returned the expected pending status (exit 1), naming migration `20261026000100_comment_timestamp_default`. Supported schema comparison showed exactly its intended default ALTER, with no other Prisma-supported difference. This does not establish equivalence of SQL-only CHECK constraints or mean the configured database is up to date. All configured data, original migration rows, catalog objects and guards remained unchanged at the final read-only comparison.

The two unrestricted 397/397 CU-BE-013B runs remain prior accepted evidence, **not new regression results for this operation**. The earlier clock-skew/retry mechanisms and administrator-only NTP configuration remain uncertain; this stopped operation made no clock/configuration adjustment and claims no new synchronization finding.

## Release decision

Local migration twelve remains **BLOCKED on restored CHECK equivalence review**. Stop here without deployment. Preserve the original failed migration-eleven preflight and CU-BE-013A/B evidence alongside this new record. Production migration/rollback, backup recovery, runtime/worker/migration privileges, secret custody/rotation, retention/erasure, external-provider approval and all other operational release gates remain open and unchanged.
