# CU-BE-010 additive migration

Migration: `20261025000400_workspace_chat`. The original seven migration files remain unchanged. Prisma 7.10.1, adapter-pg and prisma.config.ts datasource conventions remain in use.

Seven additive models: ChatPolicyEpoch, ChatMembershipPeriod, ChatMessageRevision, ChatRateEvent, ChatSocketLease, ChatSocketReceipt, ChatInvitationDisclosure (47 total). Existing room gains policy/version; messages gain optimistic version and nullable scoped epoch FK. Customer/staff identity separation, one-owner/membership constraints and scoped chat/DM reply/cursor foreign keys are preserved.

SQL adds defaults based on actual workspace kind, initial policy epochs, immutable epoch/revision evidence, preserved admission periods, one current admission, one live reporter/message report, version/text-size/deadline guards, immutable message creation/epoch/context, deferred policy/epoch consistency and a partial workspace outbox-feed index. Prisma-supported drift checks cannot verify custom trigger bodies/expression indexes; their behavior has separate PostgreSQL tests and requires migration review.

## Legacy handling and preflight

Existing room policy epochs start at migration time. **Existing messages are not assigned invented historical disclosure policies:** epochId remains NULL and normal history excludes them. Preserve their data for an explicitly reviewed evidence-based transition; do not bulk backfill FULL_AVAILABLE. Existing member joinedAt/removedAt values are copied as LEGACY_CURRENT evidence only; no unknown earlier admissions are reconstructed. New admissions/departures record the database clock. No purge/retention schedule is introduced.

Before deploying to any populated target, inspect pre-existing rooms/messages, duplicate OPEN reports and membership timestamps. Duplicate live reports or invalid historical intervals cause a non-destructive migration failure requiring review; no automatic deletion/deduplication is authorized. Audit/report/revision content needs approved purpose-bound handling before real-user launch.

Tests first upgrade a disposable database with all seven predecessors and legacy domain data, then apply migration eight. Other integration suites use separately isolated disposable databases and their original upgrade fixtures. Tests create/drop only their own named local databases. No db push or reset is used.

The configured application database is deliberately unchanged by CU-BE-010. Its earlier seven-migration initialization remains verified/resolved. Migration eight requires a fresh target inspection, verified private backup and controlled deployment review before the new code is used there. Production migration/rollback, lock/index impact, runtime role privileges and recovery remain open gates.
