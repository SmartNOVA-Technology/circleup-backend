# CU-BE-014A.2-01 — Lifecycle compatibility foundations

Contract v1.0, 2026-11-07. **FINAL BOUNDED SPECIFICATION FOR SEPARATE IMPLEMENTATION AUTHORIZATION. DOCUMENTATION ONLY NOW.** Architecture v0.1 is accepted; Q/R mechanics are recommended for owner approval, not locked. This slice is independent of those execution choices and Q-04 proof methods/durations. It does not implement any execution capability.

Authority: the owner's “A.2 Design Review and A.2-01 Finalization” instruction; [decision register](CU-BE-014-DECISION-REGISTER.md), [locked rules](../governance/LOCKED-RULES.md), [A.1 contract](CU-BE-014A.1-IMPLEMENTATION-CONTRACT.md), [revised A.2 architecture](CU-BE-014A.2-DESIGN.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md). The accepted baseline is 13 applied migrations, 56 models and 508 passing tests from [prior execution](../database/local-migration-13-resumed.md), not live inspection or a rerun here.

## 1. Exact scope and exclusions

Deliver only additive zero-valued compatibility metadata, internal authorization evaluators/projections, explicit existing-state allowlists, generation-read/capability behavior and integration into existing reads/workers without lifecycle effects. Existing legitimate auth/business operations continue under their existing rules; A.2-01 adds no new account/workspace status transition or session-revocation cause.

Do not add CLOSED/DISSOLVED/PERSONAL_RETIRED enum values, terminalAt, lifecycle requests/receipts/outcomes, proof challenges/grants, policy records, cancellation storage, new endpoints, DTO fields on existing public routes, socket events or lifecycle workers. No proof issuance, generation advancement, customer/staff role expansion, session/token revocation, task/assistance cleanup, file/quota change, identity presentation change under R-03, provider, frontend or activation. A.1 remains disabled under existing configuration and immutable RECEIVED/version 1. No A.2 execution flag is enabled by this slice.

## 2. Exact additive schema proposal

Only these three scalar fields, in the existing models:

```prisma
// Proposed additions only; not a replacement schema or a migration created here.
// User:
lifecycleVersion        Int    @default(0)
authorizationGeneration BigInt @default(0) @db.BigInt
// Workspace:
authorizationGeneration BigInt @default(0) @db.BigInt
```

Proposed future versioned migration SQL, reviewed before any implementation (no migration number assigned here):

```sql
BEGIN;
ALTER TABLE public."User"
  ADD COLUMN "lifecycleVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "authorizationGeneration" BIGINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT a201_user_foundation_zero
    CHECK ("lifecycleVersion" = 0 AND "authorizationGeneration" = 0);
ALTER TABLE public."Workspace"
  ADD COLUMN "authorizationGeneration" BIGINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT a201_workspace_foundation_zero
    CHECK ("authorizationGeneration" = 0);
COMMIT;
```

Zero is a compatibility baseline, not evidence of proof, past deactivation, an applied lifecycle operation, complete historical revocation or a receipt. Existing/new rows obtain zero through the constant defaults; do not issue UPDATE/backfill statements, alter updatedAt, create synthetic history or modify old migration rows. No new model, enum, FK, index, function, trigger, privilege, extension or existing CHECK change. Preserve migrations 1–13 byte-for-byte and all existing SQL guards; model count remains 56. Keep Prisma 7.10.1, existing generator/imports, config and driver adapter. The whole candidate expands three scalar columns and adds two CHECKs only.

The deliberately strict zero CHECKs reject negative and positive values as well as decreasing/nonintegral/NULL alternatives. This is not a live fencing epoch implementation: every supported writer leaves these fields zero. Only a later separately reviewed additive migration may replace these two temporary foundation constraints with the relevant monotonic advancement/receipt/revocation protocol. Such advancement is not a hidden A.2-01 option. No updates, triggers or grants intended to advance them are included now.

A future implementation must rehearse fresh deployment and nonempty 13-to-foundation upgrade on owned disposable PostgreSQL. Compare original rows using their original columns, plus a separate assertion that new fields are exactly zero; newly added columns naturally change whole-row JSON fingerprints and must not be mistaken for old-data mutation. All original migration rows, function/trigger/index/constraint/ACL definitions and original column values/defaults/collations remain identical. Only the exact three-column/two-CHECK delta is allowed. Keep the five existing exact restore-CHECK equivalents; no new normalization or metadata exclusion.

## 3. Internal reader and evaluator contracts

Proposed internal services/functions, not new files/routes implemented by this document:

- `readAccountCompatibility(tx, userId)` returns `{subjectUserId, userStatus, deletedAt, emailVerifiedAt, lifecycleVersion:0, accountAuthorizationGeneration:"0", schemaCapability:"FOUNDATION_V1", receiptCapability:"NOT_INSTALLED", terminalIndication:"NONE"}` from the current transaction. It proves no session eligibility by itself.
- `readWorkspaceCompatibility(tx, workspaceId)` returns `{workspaceId, workspaceStatus, workspaceVersion, workspaceAuthorizationGeneration:"0", schemaCapability:"FOUNDATION_V1", receiptCapability:"NOT_INSTALLED", terminalIndication:"NONE"}` plus required existing membership/parent data in the caller's transaction.
- `authorizeExistingContext(account, session, workspace?, operationClass)` composes existing live actor/session, membership/role, domain/history/file/DM rules with the status/generation matrix below. It never issues an execution permit or proof.
- `projectCompatibilityDecision` returns an internal minimized `{allowed, compatibility:"FOUNDATION_V1", accountAuthorizationGeneration:"0", workspaceAuthorizationGeneration:"0"|null, lifecycleExecutionAvailable:false}`. Namespace IDs and values stay paired in typed internal structures; no generic resource generation is compared across account/workspace keys. Internal diagnostics use fixed codes; public errors remain the existing SafeExceptionFilter envelope.

Missing schema/row/required fields, nonzero/unparseable/negative generations, wrong namespace ID, unknown enum/state, contradictory source evidence or unsupported reader version return DENY/UNAVAILABLE. Do not normalize NULL/undefined into zero. Older schema with absent columns is `NOT_READY`, not an inferred zero. Do not catch Prisma unknown-enum decoding as ACTIVE. Schema admission checks the supported enum labels/column/constraint signatures and absence of unsupported terminal extensions, not merely the ability to SELECT known columns. Future receipt/terminal schema requires a different reviewed capability; it must not be silently ignored by FOUNDATION_V1. No optional dynamic SQL queries against nonexistent future receipt tables.

For admitted known legacy states, receiptCapability NOT_INSTALLED plus terminalIndication NONE means the schema has no terminal store; legacy workspaces do not need future receipts for their existing archive/delete/restore behavior. This is derived from schema admission, never from a failed/ignored receipt query. FOUNDATION_V1's terminal store is not installed. Therefore no terminal state/evidence may authorize anything, and no matched-receipt claim is accepted by this version. Future receipt-aware evaluators require a separately reviewed schema capability and exact row/state/owner/kind/version/generation/audit coupling. Missing/mismatched receipt always denies; unsupported receipt lookup never means “no terminal restriction.” Injectable terminal indications in unit tests exercise denial; they do not create a production bypass or fictitious receipt table.

## 4. Exact status allowlists; existing authority remains conjunctive

| Operation class                                                                               | Explicit state allowance                                          | Other unchanged gates                                                                                                            |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Protected customer operation                                                                  | User ACTIVE, email verified, deletedAt null only                  | Matching live unrevoked/unrotated/unexpired customer Session; staff token denied                                                 |
| Registration / email verification / reset / login / refresh                                   | Preserve each existing approved purpose-specific source allowlist | No new inactive recovery or proof purpose; do not redirect them to a lifecycle handler                                           |
| Ordinary workspace listing/read                                                               | Workspace ACTIVE or ARCHIVED only                                 | Current ACTIVE membership; existing archived read-only/history constraints                                                       |
| Ordinary workspace/domain write, first-contact DM context, live workspace socket subscription | Workspace ACTIVE only                                             | Existing role/task/consent/window/epoch/admission checks; no new write permitted by counters                                     |
| Existing GROUP/BUSINESS archive command                                                       | ACTIVE → ARCHIVED; ARCHIVED same-state no-op                      | Existing current eligible OWNER; deleted/unknown denied                                                                          |
| Existing shared soft-delete command                                                           | ACTIVE/ARCHIVED → DELETED; DELETED same-state no-op               | Existing OWNER/lifecycle authority and legitimate pending cleanup unchanged                                                      |
| Existing shared restore command                                                               | ARCHIVED/DELETED → ACTIVE; ACTIVE same-state no-op                | Existing OWNER/lifecycle authority; ordinary content in DELETED remains hidden; no terminal state allowed                        |
| PERSONAL workspace                                                                            | Existing ordinary private read/write rules only                   | Current ordinary archive/delete/restore/transfer prohibition preserved; no retirement path                                       |
| Accepted DM                                                                                   | No required current shared workspace                              | Exactly two eligible accounts, accepted consent and existing blocks/closure/hide rules; no survivor or reopening exception       |
| Moderation metadata/evidence                                                                  | Existing supported case-specific policy                           | Independent staff/MFA or involved-party checks; explicit source-context states where already required; no new exceptional access |
| Unknown / CLOSED / DISSOLVED / PERSONAL_RETIRED / contradictory terminal indication           | DENY in every mode, including lifecycle/restore                   | No unsupported-state fallback, receipt fabrication or management bypass                                                          |

Read allowance is not an access grant by itself. Current plan/task tombstones, archived-plan restrictions, DM first-contact budget/consent/blocks, report secrecy, 15-minute edits, chat epochs and file CLEAN/READY/context permissions remain mandatory. Known existing User DEACTIVATED, SUSPENDED, PENDING_VERIFICATION and DELETION_PENDING remain ineligible for ordinary customer access. No new UI neutral-member/pseudonym policy is implemented; R-03 and Q-14 stay pending. Existing deleted-identity masking is preserved.

## 5. Integration and generation reads

Use the [160-registration/internal-path inventory](CU-BE-014A.2-DECISIONS-AND-TESTS.md) as the coverage list. Replace negative `status != DELETED` assumptions with explicit existing-state allowlists at WorkspaceAccess.scope, workspace list JOIN, restore/lifecycle mapping, PlanTaskAccess background paths, chat reads/recovery, moderation.availableContext, file-context/streaming guards and notification/replay paths wherever parent authorization is currently required. Do not change recipient-owned historical safe notification visibility after departure or add a shared-workspace requirement to accepted DMs.

Retain actor User NO KEY UPDATE → established sorted workspace advisory/row → existing member/child lock order and bounded serialization/deadlock retry discipline. Evaluators operate in the caller's authorization transaction or established per-chunk delivery transaction, not on a cached guard result. They perform SELECTs only. No evaluator writes a lifecycle audit/receipt, updates account/workspace, revokes tokens or claims legal processing. Existing legitimate business auditing continues unchanged.

For new worker executions, capture separate `(User.id, accountGeneration)` and, when relevant, `(Workspace.id, workspaceGeneration)` internally; re-read current account/parent eligibility, exact IDs, generation zeros and existing lease token/deadline at the current publication boundary. This slice adds no generation columns to jobs/leases/sessions, changes no queued job states and cancels no assistance. Do not mark old jobs as lifecycle-verified. Jobs without capture follow only their already approved current-state/lease validation; they cannot satisfy a later nonzero-generation writer's admission gate.

Worker participant/parent selection follows the existing domain policy exactly: an original uploader, creator or historical assignee is not automatically the acting customer. Reading its compatibility metadata creates no new ACTIVE-uploader requirement, content entitlement or R-04 file rule. Trusted scan classification/lease bookkeeping and historical safe-notification handling retain their existing supported legacy-state checks; do not reclassify them as a new customer content write or introduce cancellations/suppression merely to adopt a reader. Unknown future state/capability is still denied. Assistance approval continues to require its already approved active participant/parent eligibility.

Since all generations remain zero, captures provide compatibility/type checking only. They do not detect every historical ACTIVE→ARCHIVED→ACTIVE cycle, provide a revocation epoch, prove complete old-job fencing or replace current authorization. Any nonzero current value is unsupported and denies; two equal zeros never override inactive/terminal/missing-receipt evidence. No new realtime event, connection invalidation or counter-based session revocation. Existing normal removal/archive/session behavior continues as before.

## 6. Feature gates, old processes and deployment

Propose one narrowly named read capability, `LIFECYCLE_COMPATIBILITY_READS_ENABLED`, default false. It enables only the new internal compatibility reader/check path. The implementation must deny enabling it unless the exact foundation schema and zero constraints are present. This is not an A.1 intake or A.2 execution flag. No broad `LIFECYCLE_ENABLED`, proof provider, lifecycle writer or staff permission is added. Production/local configuration is not changed by implementation tests or this design task.

Future approved rollout: verify historical hashes and absence of unsupported fields/states; rehearse additive migration; deploy schema with constant defaults/zero constraints; deploy compatible readers using approved version admission; run read-only/synthetic checks; separately approve enabling the read capability. Old binaries can coexist during this foundation-only expansion because enums/status values/public DTOs are unchanged and omitted new columns default zero. This compatibility does not apply to future terminal writers or generation advancement.

Before any later writer: drain/revoke admission for all old readers/workers, deploy receipt-aware allowlists and actual publication fencing, review stored legacy work, complete Q-11 capacity/operational gates and approve the later migration replacing zero constraints. A.2-01 passing tests does not waive these gates. Unknown schema/state fails closed even when the read feature is disabled; controlled feature-off fallback may use existing known legacy paths only while the deployment proves no terminal writer/nonzero generation can exist. Do not hide schema mismatch behind fallback.

Rollback-by-disable leaves additive columns and constraints in place; never drop history or weaken existing guards to roll back. Future configured-local migration still needs separate inspection, private backup, actual restored rehearsal and controlled authorization; production has independent review. No configured database is connected to or changed in this documentation task.

## 7. Synthetic PostgreSQL / HTTP / worker test plan

These are required future implementation tests, not executed here. All writes use operation-owned disposable databases; no fixture may modify the configured application database or disable a guard.

| ID          | Required verification                                                                                                                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-PG-01     | Fresh migration deployment and nonempty 13-to-foundation upgrade; thirteen original SQL checksums/history preserved; original-column row fingerprints/ACLs/defaults/guards unchanged; exactly three zero scalar fields and two CHECKs; 56 models unchanged                                                                                              |
| F-PG-02     | New/existing rows default zero; negative/positive/NULL final typed counter values rejected; PostgreSQL numeric-to-integer casts are evaluated by their resulting stored integer, not falsely claimed lexically forbidden; SQL and Prisma reads return namespace-correct BigInt/Int values; no updatedAt/status/session mutation from additive migration |
| F-PG-03     | Valid existing register/verify/login/refresh/logout/reset, workspace archive/delete/restore, task completion/departure/history operations remain valid under existing guards and zero constraints. Counters stay zero; no new revocation cause                                                                                                          |
| F-EVAL-01   | Table-driven every User/Workspace state, unknown states, wrong ID/namespace, omitted/null/invalid counter, fake missing/mismatched terminal receipt indication: deny. Equal account/workspace decimal values do not make their namespaces substitutable                                                                                                 |
| F-HTTP-01   | Every affected current handler's state/role matrix; exact existing public response/DTO/error/no-store shapes. Protected inactive/staff/foreign-user access denied; archived reads preserved; deleted content denied, authorized ordinary shared restore preserved                                                                                       |
| F-HTTP-02   | Zero new lifecycle/proof/confirm/cancel/retire/outcome routes and zero A.1 changes; new internal fields absent from normal response snapshots; existing member display and file-context/quota behavior unchanged                                                                                                                                        |
| F-WORK-01   | New worker capture/re-read IDs, current account/parent eligibility and current lease fences; no-capture legacy behavior not labeled epoch-secure; unexpected nonzero/missing schema injection denies publication without writing a lifecycle effect, cancelling work or releasing quota                                                                 |
| F-STREAM-01 | Existing streaming per-chunk checks remain; no new direct URL/download right; current archive/deletion/removal/auth revocation behavior remains tested under ordinary approved paths, with no A.2-triggered revocation                                                                                                                                  |
| F-ROLL-01   | Old/new reader coexistence on supported zero-only schema; feature default false; enabling on old/mismatched schema refused; disabling does not authorize unknown/terminal input. Simulated future receipt/nonzero capability refused until separately deployed protocol                                                                                 |
| F-REG-508   | Full unrestricted existing 508 tests, zero failed/skipped, plus new foundation tests; fresh deployment/upgrade/status/drift/redeploy no-op; Prisma format/validate/generate, typecheck/build, lint/format, current OpenAPI/Socket.IO checks, dependency audit and Git whitespace                                                                        |

Raw DB probes test only existing enums and proposed zero constraints; future terminal values/receipt mismatches belong in pure evaluator fixtures for this slice, not fabricated PostgreSQL enum/table changes. Integration fixtures contain valid synthetic history; no future timestamps, disabled epoch/immutability guards, clock changes or widened timeouts. Record actual totals/failures/skips and preserved original evidence when the implementation is authorized.

## 8. Readiness and acceptance boundary

**Independently implementation-ready as a bounded synthetic foundation contract, subject to explicit implementation authorization and review of the actual future migration diff.** Product recommendations and unresolved legal/proof decisions do not prevent these non-executing compatibility foundations. They remain blockers to the later corresponding execution/real-data capabilities, not implicitly resolved by foundation tests.

No execution capability, real-data intake/activation, production deployment or configured-local migration is authorized. C-01–C-08, Q-04/Q-08/Q-11/Q-12/Q-13/Q-14 remain explicitly OPEN. R/Q recommendations are not locked. Receipt/proof/intents and terminal-state SQL from the broader six-model A.2 design are later-slice proposals and must not enter A.2-01. The 508-pass baseline remains prior evidence until a future implementation reruns it.

## Implementation evidence — 2026-11-07

The owner subsequently authorized complete A.2-01 implementation and operation-owned disposable testing only. The bounded v1.0 requirements above remain the governing contract; its issuance-time “documentation only” wording records the earlier finalization operation. See [actual implementation and validation](cu-be-014a201-completion.md). No configured database deployment or later lifecycle execution is authorized. The new generated Prisma client requires the additive foundation schema before startup with either flag; older schema is NOT_READY, never inferred zero. Controlled schema-first deployment is a separate approval. Q/R recommendations and all legal/security decisions remain open.
