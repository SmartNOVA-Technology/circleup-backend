# Fourth migration and integrity notes

prisma/migrations/20261024000400_workspace_lifecycle/migration.sql is a reviewed SQL-only additive migration. The 40-model Prisma schema and first three migrations are preserved; no schema model/column additions or dependency changes were needed.

- Personal membership guard rejects any additional member account, including removed-history rows, and uses the established workspace lock order.
- A partial unique index permits only one PENDING OwnershipTransfer per workspace. Expired pending records are resolved before creating a replacement.
- Transfer CHECKs enforce distinct source/recipient, expiry chronology and acceptedAt/status pairing. Identity/expiry and terminal transfer history cannot be rewritten. PERSONAL transfer records are rejected.
- BR-MEMBER-001 adds an active-task-assignee guard: non-deleted TODO/IN_PROGRESS tasks cannot reference a REMOVED historical membership. The membership is share-locked, pairing with departure's target-member lock to prevent late assignment after cleanup. Missing membership still fails the existing composite FK, preserving original error/integrity behavior.

No established owner/tenant/FK/soft-delete/archived-plan or task-assistance read-only constraint was weakened, replaced or bypassed. The task-assignee guard supplements the existing membership FK; it does not provide endpoint authorization. Current task cleanup filters out frozen/historical contexts, and does not invent a bypass flag for archived task writes. Future task services must maintain the documented workspace/member/task lock ordering and restore-time reconciliation.

Migration application uses the existing disposable runner: create a unique local database, deploy all four migrations, check migrate status and Prisma-supported drift, execute real PostgreSQL/HTTP tests, verify repeat deployment has no pending migrations, then drop only that database. No db push, destructive reset, production migration or production seed is used. A clean Prisma diff does not inspect SQL-only rules; integration tests are the evidence for these guards/indexes.

Before deploying to any populated environment, inspect for legacy extra personal memberships or multiple pending transfers; the new constraints must not silently rewrite existing business records. Review migration/rollback and runtime-role privileges. Runtime roles must not own tables, disable triggers or have TRUNCATE/migration authority. The schema still lacks a completion timestamp column; adding one belongs to the reviewed task ticket, not fabricated backfill in membership cleanup.

## Fifteenth migration — recipient decline, 2026-11-08

`20261108000100_ownership_transfer_decline` appends DECLINED to the existing enum, adds a narrow guarded pending-to-declined branch and a declined-only delete trigger using the existing history function. No columns/models or original fourteen migrations change. Decline time remains the existing audit transaction timestamp; acceptedAt stays null. All original FK/CHECK/index/owner protections remain intact. [Full behavior, authorization and migration contract](ownership-decline.md). Disposable fresh and fourteen-to-fifteen rehearsals compare original rows/history/catalog and an independent reference. Configured-local deployment is NOT authorized here; require a separately approved controlled migration procedure.
