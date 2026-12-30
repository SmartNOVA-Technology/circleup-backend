> CU-BE-013 extension (2026-10-25): migration eleven adds five justified models (55 total), optimistic task discussions, scoped immutable report/case/decision/appeal references and independent reviewer/party constraints. Earlier ten migrations and integrity rules are preserved. [Actual migration rationale, SQL/application boundaries and unresolved limits](cu-be-013-migration.md). Configured development database remains at ten applied migrations; only disposable databases are upgraded in this ticket.

# Initial development migration

prisma/migrations/20261024000100_initial_domain/migration.sql contains generated tables, enums, indexes and FKs followed by reviewed PostgreSQL-only constraints/functions/triggers. It is wrapped in BEGIN/COMMIT so a failed initial migration does not leave partial domain DDL. migration_lock.toml pins PostgreSQL.

Generation used installed Prisma 7.10.1:

```sh
npm run prisma:format
npm run prisma:validate
npm run prisma:generate
npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output prisma/migrations/20261024000100_initial_domain/migration.sql
```

The generated SQL was reviewed and amended before application. Reference SQL was not executed automatically. This initial migration has only been applied to disposable local test databases; no production or existing development application data was migrated. No db push, migrate reset or migrate resolve shortcut was used.

```sh
npm run test:domain
```

The runner uses the local PostgreSQL connection only to create a unique circleup_test_be002_* database, overrides DATABASE_URL for migration commands, runs migrate deploy and migrate status, executes integration tests, verifies a second deploy is a no-op, then drops its own database even on failure. The role needs CREATEDB. Tests use only synthetic identities/content; transaction fixtures roll back except concurrency fixtures, which disappear when the database is dropped. Raw SQL fixture inserts test actual FK/index/CHECK/trigger enforcement, and a generated Prisma client test checks adapter compatibility.

Future schema changes require a new reviewed migration. Do not edit the initial SQL after deployment outside these disposable review runs. Preserve SQL-only invariants when generating subsequent migrations: Prisma schema diff cannot prove trigger correctness. Inspect pending SQL and rerun integrity tests. SQL functions use invoker rights; deploy runtime roles with least privilege and prohibit trigger-disable/TRUNCATE capabilities.

A rollback rehearsal for this ticket consists of destroying and rebuilding only the disposable database and verifying atomic rollback of invalid transactions. There is no production down migration or backup restore claim. Production backup/restore, rollout/rollback and controlled erasure remain release gates.

## CU-BE-006 fifth migration

20261025000100_task_completion adds Task.completedAt and SQL transition/history enforcement; see [migration review](../plans/migration.md). The plan/task runner tests a real four-to-five migration upgrade with a pre-existing completed fixture, verifies status/drift/repeat deployment, and drops its own disposable database. No production application is authorized/performed here.

## CU-BE-007

The sixth additive migration introduces durable observed assignment history and a persisted assistance reminder marker, preserving all previous guards and 40 models. See [migration/legacy handling](../volunteering/migration.md) and [workflow/worker integrity](../volunteering/behavior.md). Unknown legacy unassigned history is not fabricated, frozen SQL guards are not bypassed, and system decisions use nullable audit actor plus explicit SYSTEM metadata.

## CU-BE-008

The seventh additive migration extends Notification/NotificationPreference/OutboxEvent with recipient/event deduplication, channel outcomes, availability/leases/retries, safe failure/replay state and restrictive FKs/binding guards. Existing 40 models and earlier migrations remain. Legacy read/history rows are preserved without historical email replay. See [migration review](../notifications/migration.md), [delivery semantics](../notifications/behavior.md) and [credential delivery gate](../notifications/credential-delivery-gate.md). No automatic retention or secret recovery policy is invented.

## Authorized local application migration after CU-BE-009

The configured development database was inspected, backed up and migrated only after explicit user authorization and successful rehearsal against a restored disposable copy. See [operation record](local-development-migration-2026-10-25.md). This supersedes the earlier local pending-migration blocker and does not authorize automatic resets or production rollout.

## CU-BE-010 migration eight

Reviewed additive migration `20261025000400_workspace_chat` is tested on disposable databases only. Configured-target deployment is pending fresh inspection/backup. See [chat-migration.md](chat-migration.md).

## CU-BE-011 additive DM integrity

See [DM migration notes](../direct-messages/migration.md). Nine versioned migrations, 47 models; explicit consent/context/closure fields, managed-record guards and preserved legacy quarantine. No prior constraint was weakened and no configured-target deployment occurred.

## CU-BE-012 additive secure-file schema

[Migration ten review](../files/migration.md) documents the three new models, immutable object/version/quota/job fields, nullable legacy attachment references and unchanged earlier guards. [Field PII inventory](pii-register.md) and [ERD](erd.md) match the actual 50-model schema. Legacy objects remain untrusted/unexposed pending approved inventory and quota reconciliation; no fabricated proof or physical purge occurs.

## CU-BE-013B migration twelve — comment timestamp default

`20261026000100_comment_timestamp_default` changes only the native `TaskComment.createdAt` default to `date_trunc('milliseconds', CURRENT_TIMESTAMP)`. It retains precision 3 and transaction-time anchoring; no rows, historical migration files, guards, indexes or other constraints are changed. Prisma 7.10.1 uses the matching `dbgenerated` expression. Repeated native and Prisma statements in one transaction retain the same floored transaction timestamp.

Fresh disposable deployments and an eleven-to-twelve upgrade rehearsal verify status, supported drift, no-op deployment, original row fingerprints and unchanged SQL guards. See [CU-BE-013B evidence](cu-be-013b-timestamp-recovery.md). The configured local database remains at eleven: migration twelve is ready for a separately approved inspection, private backup, restoration rehearsal and controlled deployment. Its expected pending status and single default difference are not an unexplained drift waiver.

## Controlled local migration twelve completed — 2026-10-26

Following independent verification of the exact TaskCommentReport CHECK rendering, a narrow comparator correction, fresh private backup/restoration and restored/fresh migration rehearsal, unchanged `20261026000100_comment_timestamp_default` was deployed to the configured local development database. All twelve checksums match, existing data and eleven earlier migration records are preserved, the sole schema delta is the approved comment default, status is up to date, supported drift is empty and repeated deployment is a no-op. Read-only adapter checks and the unrestricted 422-test regression passed. See [complete equivalence/deployment evidence](migration-12-equivalence-review.md); the earlier [stopped preflight](local-migration-12-preflight.md) is preserved. No production deployment or CU-BE-014 implementation occurred.

## Migration thirteen — CU-BE-014A.1

`20261101000100_privacy_review_intake`: one additive non-executing request table, inverse Prisma User/AuditEvent relations, subject/client idempotency and listing indexes, Restrict FKs, literal/digest/time/immutability/audit guards. See [review and disposable upgrade procedure](cu-be-014a1-migration.md) and [completion evidence](../privacy/cu-be-014a1-completion.md). No configured application database deployment is authorized by this ticket. Existing migrations one through twelve are unchanged.

## CU-BE-014A.2-01 — additive migration fourteen

`20261107000100_lifecycle_compatibility_foundation` adds only User.lifecycleVersion (integer zero), User.authorizationGeneration and Workspace.authorizationGeneration (bigint zero), each NOT NULL DEFAULT 0, plus two validated zero-only CHECKs. Thirteen historical migrations are SHA-256 unchanged. Fresh and nonempty thirteen-to-fourteen upgrade/catalog/data/history/status/drift/no-op/adapter validation runs only on independently owned disposable PostgreSQL 17.7. [Detailed evidence and rollout restriction](../privacy/cu-be-014a201-completion.md). No configured application database deployment is performed.

Schema-first rollout is required: the new Prisma 7.10.1 client refuses schema thirteen even with LIFECYCLE_COMPATIBILITY_READS_ENABLED=false; it never invents missing zero values. Old-column writers can coexist after this additive migration. A later controlled configured-local deployment needs separate inspection, backup, actual restoration/comparison, rehearsal and approval. Never run this migration there as part of test setup. No new lifecycle status, counter advancement, trigger, function, index, FK, privilege, backfill or historical timestamp change is included.
