# CU-BE-005 completion report

Implementation complete for review on 2026-10-24. CU-BE-006 has not started. The explicitly approved BR-MEMBER-001 is locked in governance and implemented without weakening existing PostgreSQL integrity rules.

## Delivered

- Customer workspace, membership, invitation and ownership services/controllers with 19 versioned REST operations. Verified customer sessions, scoped membership, centralized role/lifecycle policy, strict DTOs, PII allowlists and no-store responses protect all operations. Management identities grant no workspace authority.
- Atomic workspace/OWNER creation; personal isolation; archived read-only state; owner-only shared soft deletion/restoration with children/history retained.
- OWNER/ADMIN/MEMBER permissions, immediate scoped departure/removal revocation, historical membership reactivation as MEMBER, and BR-MEMBER-001 transactional assignment/collaborator cleanup. Completed, soft-deleted and archived history remains intact.
- Email-bound hashed single-use invitation lifecycle, minimal matching-email preview, concurrent-safe acceptance, revocation and explicit caller-supplied expiry.
- Recipient-consented atomic ownership transfer with expiry/cancellation, former-owner ADMIN role, one-owner invariants and transactional participant notifications.
- Safe audit/outbox/notification events, including previous assignee and from/to status for modified assignments. No customer-auth or independent staff-auth behavior was replaced.
- Additive fourth SQL migration, preserving the original three migrations and the 40-model Prisma schema. Personal membership guard, pending-transfer uniqueness, transfer chronology/history guards, and departed-member active-assignment guard supplement existing constraints.
- Real PostgreSQL/HTTP tests, workspace OpenAPI generation/drift validation, CI integration, behavior/migration notes, regenerated schema/ERD/field-level PII inventory.

See [behavior](behavior.md), [migration notes](migration.md), [OpenAPI](../contracts/workspaces.openapi.json), [database integrity](../database/integrity.md), and [locked rules](../governance/LOCKED-RULES.md).

## Executed results

| Check                                          | Actual outcome                                                                                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma format / validate / generate            | Passed with installed Prisma 7.10.1; no downgrade                                                                                         |
| Development migration application              | All four migrations applied successfully to uniquely named disposable local PostgreSQL databases                                          |
| Prisma migrate status                          | Up to date on migrated disposable databases                                                                                               |
| Prisma migration diff                          | No Prisma-supported schema differences detected; SQL guards verified by tests                                                             |
| Repeat migration application                   | No pending migrations; successful no-op                                                                                                   |
| Workspace PostgreSQL/HTTP suite                | **22 passed**, including approved BR-MEMBER-001 coverage and concurrent removal/reassignment/listing, acceptance and ownership operations |
| Foundation/customer/management unit suite      | **19 passed**                                                                                                                             |
| Existing domain PostgreSQL suite               | **25 passed** with all four migrations                                                                                                    |
| Existing customer HTTP suite                   | **19 passed**                                                                                                                             |
| Existing management HTTP suite                 | **18 passed**                                                                                                                             |
| Existing database connection integration       | **1 passed**                                                                                                                              |
| Combined executed automated tests              | **104 passed** across separately executed suites; no skipped test suites                                                                  |
| TypeScript typecheck and build                 | Passed                                                                                                                                    |
| ESLint                                         | Passed                                                                                                                                    |
| Prettier formatting                            | Passed                                                                                                                                    |
| OpenAPI generation and validation/drift checks | Passed: customer 12, management 18, workspace 19 operations                                                                               |
| Schema/ERD/PII documentation generation        | Passed for 40 models                                                                                                                      |
| Dependency audit                               | Zero known vulnerabilities reported                                                                                                       |
| Git diff whitespace check                      | Passed                                                                                                                                    |

Workspace tests use real PostgreSQL, application HTTP requests, real customer JWT/session checks and actual SQL constraints. Only the external email provider is replaced by an in-memory capture. Invalid database writes and HTTP requests, audit-failure transaction rollback, and race outcomes are asserted. No real external emails, notification delivery, frontend, production deployment or production migration were performed. PostgreSQL test databases were created/migrated/dropped by the isolated runner; configured application/production data was not reset or migrated.

Coverage includes personal activation uniqueness; shared creation and paging; scoped roles; email-bound/expired/revoked/consumed invitations; concurrent invitation acceptance; removal/rejoin; every task status plus archived and soft-deleted histories; collaborator/assistance cleanup; cross-workspace history/access isolation; late assignment rejection and concurrent reassignment; immediate scoped access revocation and coherent concurrent listings; transfer consent/races/cancellation/expiry; one-owner checks; lifecycle restoration; management/customer separation; safe projections/audits; and transaction rollback on audit failures.

The working tree includes preceding-ticket work and supplied documentation. Nothing was committed/pushed; pre-existing changes and deletions were retained.

## Remaining risks and decisions

1. **Completion timestamp schema gap:** existing Task has no completedAt field. Completed rows are preserved wholesale and tested for equality; no timestamp is fabricated from updatedAt. CU-BE-006 must review the timestamp representation, migration and legacy-data treatment before exposing task completion APIs. BR-MEMBER-001 remains binding.
2. **Restore-time eligibility:** archived/soft-deleted assignment history is intentionally retained. Future plan/task restoration must reconcile inactive assignees/collaborators transactionally before exposing active work. Future task writers must use the established workspace/member/task lock order, audit transitions and retry database deadlock/serialization failures. The new SQL guard prevents a late active assignment to a removed membership but does not replace application authorization.
3. **Expiry sign-off:** invitation and transfer expiry are required explicit future values. No seven-day or other product default/maximum was adopted; product sign-off remains required for deployment defaults. Expiry is checked synchronously; background expiry sweeps are not part of this ticket.
4. **Delivery:** audit/outbox/notification rows are transactional. External fan-out/notification preferences and durable mail retries are not implemented. Invite email inherits best-effort, after-commit process-memory dispatch; lost delivery requires owner/admin revocation/reissue. The configured gateway must support WORKSPACE_INVITATION and redact payloads. Tests do not establish real provider delivery.
5. **Deployment:** populated environments require checking legacy pending transfers/personal memberships, migration review, operational monitoring and least-privilege runtime roles. Tests cover disposable local PostgreSQL only. Do not grant runtime trigger-disable/table-owner/TRUNCATE privileges. Privacy/retention/erasure operations remain their approved later scope.
6. **Owner closure:** no approved separate owner-departure-after-closure procedure was supplied; archive/delete preserve the owner and cannot bypass transfer-before-leave. No closure policy was invented.

## Recommendation

Review CU-BE-005, particularly BR-MEMBER-001, timestamp representation, restore-time reconciliation and delivery/expiry decisions. After review, proceed to **CU-BE-006 — Plans and Tasks**, reusing workspace authorization and deterministic transaction ordering. Require completion timestamps and inactive-member restoration handling in that ticket's design and migration review. No plan/task endpoints or other later-ticket business features were implemented here.
