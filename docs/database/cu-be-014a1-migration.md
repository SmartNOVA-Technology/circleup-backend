# CU-BE-014A.1 — Privacy-review intake migration

2026-11-01. Additive migration `20261101000100_privacy_review_intake` is migration thirteen in this repository. It adds one ten-field model (PrivacyReviewRequest), bringing the schema to 56 models. It does not add User/Workspace lifecycle states or reuse ErasureRequest. Migrations one through twelve remain checksum-unchanged.

Authority: [final contract](../privacy/CU-BE-014A.1-IMPLEMENTATION-CONTRACT.md), followed by the owner's explicit development-implementation authorization. The contract's earlier “not implemented” statements describe its issuance status. Only synthetic disposable testing is authorized; this migration has **not** been deployed to the configured application database.

The new table has Restrict subject and unique creation-audit foreign keys; subject/client-key uniqueness across kinds; a subject/UUID listing index; exact kind/RECEIVED/version-1/contract checks; lowercase 64-character digest-shape CHECK; millisecond-floored transaction-time default; insert time-origin guard; UPDATE/DELETE rejection; and an initially deferred constraint trigger requiring the exact matching immutable creation-audit tuple. Digest semantics belong to the service; no crypto extension or database authentication context is invented. An arbitrary privileged SQL writer is not an authenticated customer.

Normal request writes cannot mutate/delete a receipt. This protects integrity for this slice, not permanent-retention authorization: lawful disposal requires its own reviewed additive design. No existing guard, audit immutability rule, history field, file accounting, privacy hold or customer/staff relation is weakened.

## Disposable validation

The runner connects to PostgreSQL's maintenance database to create a uniquely named operation-owned test database. It never connects to the configured application database. This operation uses a separate temporary local PostgreSQL 17.7 container with a dynamically assigned loopback port and no existing application volume. Authentication without a password is restricted to that isolated synthetic test instance, not a production recommendation. The container and all its test databases are removed after verification; no provider is activated.

The fresh path deploys all thirteen migrations, checks status, Prisma-supported drift and repeated deployment. The upgrade path deploys the original twelve to an operation-owned database and seeds explicitly synthetic legacy fixtures, snapshots all original rows/history/column types/defaults/nullability/collations/functions/triggers/constraints/indexes, deploys thirteen and compares the preserved objects exactly. New reverse-FK enforcement triggers on User/AuditEvent are the only expected additions on existing tables; their definitions remain separately checked as part of the new FK constraints. Original guards remain enabled and unchanged. The audit guard pins its search path and qualifies the real public AuditEvent table; temporary-table substitution is explicitly rejected. The new SQL-only semantics are tested independently through invalid SQL and transaction commit failures; Prisma-supported drift is not a substitute for those tests.

The timestamp suite retains its eleven-to-twelve rehearsal as a separate intermediate step before the final thirteen-migration deployment. Its historical-completion/default/future-insert assertions remain; only its final expected migration count changes. No historical migration file is edited.

See the [completion report](../privacy/cu-be-014a1-completion.md) for actual execution results and failed-attempt evidence. A separately approved configured-development inspection, fresh private backup, restore rehearsal and controlled deployment is still required before migration thirteen may be applied there. Production privileges, rollout/recovery, retention/notice/security review and runtime activation remain independent gates.

## Final executed evidence

The unrestricted run passed 508/508 with zero skips, including 86 new intake tests and all 422 prior tests. Fresh deployment and the twelve-to-thirteen preserved-snapshot upgrade passed status/drift/redeploy and actual SQL/Prisma tests; all test databases and the dedicated container were removed. The reviewed migration SQL SHA-256 is `e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899`. No configured database deployment occurred. See the completion report for earlier failed test-fixture/count attempts and remaining release gates.
