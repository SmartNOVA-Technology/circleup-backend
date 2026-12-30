# Local development database inspection and migration — 2026-10-25

Following the user's explicit instruction to inspect, identify and back up the configured database before migration, the local application database was initialized safely. This supersedes the configured-target pending-migration finding in the historical CU-BE-009 report; it does not close production or missing-MVP gates.

## Target identification and inspection

NODE_ENV was development. DATABASE_URL resolved to localhost:5432/circleup with role circleup, matching the repository Compose POSTGRES_DB/POSTGRES_USER defaults. Docker provenance was independently checked: Compose project circleup-backend, service postgres, container circleup-backend-postgres-1, image postgres:17.7-bookworm, host publication restricted to 127.0.0.1:5432. The connected server reported PostgreSQL 17.7, the expected database/role and no replication recovery.

Read-only inspection found the public schema, no application tables or migration history, no user views/materialized views/sequences/foreign tables, and no other connected clients. No customer/staff/workspace data existed. Connection passwords and row contents were never printed.

## Backup and rehearsal

A custom-format pg_dump was taken before any migration, using the matching PostgreSQL 17 container tooling. The private backup is outside the repository:

`/Users/mac/.codex/backups/circleup-backend/2026-10-25T12-44-04.095Z-be326669/before-migrations.dump`

The directory has mode 0700; dump and manifest files have mode 0600. The sibling manifest.json records target identity, backup byte length/SHA-256, migration SQL checksums, before/after observations and successful rehearsal/application. It contains no passwords. The database backup excludes ownership/ACL restoration; it is not a cluster/global-role backup or a production recovery certification.

The archive was verified with pg_restore --list and actually restored into a uniquely named disposable preflight database. All seven existing reviewed migrations were deployed there, followed by migration status, Prisma-supported schema diff and repeat deploy/no-op. Every check passed. Only that disposable preflight database was dropped afterward; the development database was not reset or recreated.

## Application and verification

The target was checked again for unexpected tables before application. Existing versioned migrations were applied with prisma migrate deploy; no migration file was edited, db push used or seed run. All seven history records finished successfully with no rollback records. Target migrate status reports up to date, supported schema diff reports no difference and repeat deployment reports no pending migrations.

A read-only smoke check through the compiled application's Prisma PostgreSQL driver adapter successfully selected task/notification/outbox columns. All 40 application tables are present and empty; migration history is retained separately. This establishes local schema/adapter readiness, not complete end-to-end frontend functionality or production readiness.

Do not restore the old empty backup over a database that subsequently gains valuable data as an automatic rollback. Future changes require fresh inspection/backups and reviewed forward/restore procedures appropriate to the actual data. No automatic reset, production migration/provider activation or business-feature implementation was performed.
