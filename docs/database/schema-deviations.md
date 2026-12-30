> CU-BE-013 extension (2026-10-25): migration eleven adds five justified models (55 total), optimistic task discussions, scoped immutable report/case/decision/appeal references and independent reviewer/party constraints. Earlier ten migrations and integrity rules are preserved. [Actual migration rationale, SQL/application boundaries and unresolved limits](cu-be-013-migration.md). Configured development database remains at ten applied migrations; only disposable databases are upgraded in this ticket.

# Changes from the reference draft

Source: docs/backend/schema.reference.prisma, retained unchanged. All 37 models and reference enums are integrated. The older SCHEMA-VALIDATION.md inventory lists 27 pre-communications models; the actual v3.2 reference contains 37.

1. Replaced prisma-client-js with the supported prisma-client generator, preserving foundation output src/generated/prisma and ESM imports. Removed datasource.url from the working schema; datasource connection stays in prisma.config.ts, which now declares migrations.path. The untouched reference actually fails Prisma 7.10.1 with P1012 on its datasource URL.
2. Added workspaceId to Task, TaskCollaborator, CollaboratorSuggestion, TaskComment, TaskAttachment and TaskAssistanceRequest. Task->Plan and child->Task use composite scope FKs; Plan/Task expose (id,workspaceId) unique keys. Historical membership-scoped FKs cover creators, assignees, collaborators, reviewers and other actors alongside their existing User FKs.
3. Added optional workspaceId to ChatMessage/ChatReadCursor/ChatAttachment; upload intents also store roomId/conversationId so authorization context exists before a message is bound. Added missing cursor room/conversation/message relations, DM participant references, workspace-member references and same-context composite reply/cursor/attachment relations. Added composite unique keys required as FK targets. Prisma inverse relation fields mirror these real FKs.
4. Changed all reference FK onUpdate actions to Restrict, matching onDelete Restrict. Moving a user/workspace/message identity must not silently move dependent records across security boundaries.
5. Added SQL-only partial uniqueness, CHECKs, immutable identity/binding guards, deferred owner/DM/content checks, current chat actor checks, append-only audit guards and task soft-delete/archive guards. See integrity.md for exact scope and application responsibilities. The manual SQL reference was reviewed: camelCase columns and the four chat context/cursor checks were incorporated, with explicit FKs and further approved invariants added.
6. No token expiry default, invitation duration, attachment size/MIME quota, edit/delete window, retention duration, DM eligibility/consent policy or support access privilege was invented. The reference ManagementTokenPurpose enum remains unused until staff recovery/auth design; no unapproved auth flows were added.

Membership uniqueness stays stronger than “unique ACTIVE membership” because the reference already uniquely identifies one membership row per workspace/customer. Removed membership is reactivated rather than duplicated. The active-owner lower bound applies to ACTIVE workspaces; the partial owner upper bound also prevents duplicate active owner roles on archived/deleted workspaces.

Email-bound invite acceptance is immutable evidence, not a continuing FK to the customer's mutable email address. Later email changes do not rewrite historic invitation evidence. Approved assistance remains a live request until cancelled to avoid duplicate accepted helper relationships.

Audit target IDs are polymorphic and remain transactionally checked application references; customer/staff actor and workspace references are real Restrict FKs. Full target authorization, tenant read isolation, legal erasure and outbox correctness require later services and tests. This ticket does not claim those features are implemented.

## CU-BE-006

Task.completedAt is an additive nullable TIMESTAMPTZ(3) activity timestamp, absent from the reference draft. No legacy completion time is fabricated. The fifth versioned migration enforces transition-generated completion evidence without modifying previous integrity guards. No models, identity boundaries or dependencies were removed/replaced. See ../plans/migration.md.

## CU-BE-007

The sixth additive migration introduces durable observed assignment history and a persisted assistance reminder marker, preserving all previous guards and 40 models. See [migration/legacy handling](../volunteering/migration.md) and [workflow/worker integrity](../volunteering/behavior.md). Unknown legacy unassigned history is not fabricated, frozen SQL guards are not bypassed, and system decisions use nullable audit actor plus explicit SYSTEM metadata.

## CU-BE-008

The seventh additive migration extends Notification/NotificationPreference/OutboxEvent with recipient/event deduplication, channel outcomes, availability/leases/retries, safe failure/replay state and restrictive FKs/binding guards. Existing 40 models and earlier migrations remain. Legacy read/history rows are preserved without historical email replay. See [migration review](../notifications/migration.md), [delivery semantics](../notifications/behavior.md) and [credential delivery gate](../notifications/credential-delivery-gate.md). No automatic retention or secret recovery policy is invented.

## CU-BE-010 additive deviations

The reference remains unvalidated historical input; seven additive coordination/evidence models and message/room fields implement v3.4. See [chat-migration.md](chat-migration.md). No DM/file implementation is implied.

## CU-BE-011 additive DM integrity

See [DM migration notes](../direct-messages/migration.md). Nine versioned migrations, 47 models; explicit consent/context/closure fields, managed-record guards and preserved legacy quarantine. No prior constraint was weakened and no configured-target deployment occurred.

## CU-BE-012 additive secure-file schema

[Migration ten review](../files/migration.md) documents the three new models, immutable object/version/quota/job fields, nullable legacy attachment references and unchanged earlier guards. [Field PII inventory](pii-register.md) and [ERD](erd.md) match the actual 50-model schema. Legacy objects remain untrusted/unexposed pending approved inventory and quota reconciliation; no fabricated proof or physical purge occurs.
