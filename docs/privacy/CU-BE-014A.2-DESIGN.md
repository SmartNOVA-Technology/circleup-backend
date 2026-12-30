# CU-BE-014A.2 — Account lifecycle and workspace dissolution design

Design v0.2, 2026-11-07 (v0.1 architecture baseline accepted). **DOCUMENTATION ONLY; NOT EXECUTION OR ACTIVATION AUTHORIZATION.** The owner's A.2 design instruction approves producing this package. B-01–B-10 and locked rules remain authoritative; proposed encodings, DTOs, proof policies and dependency dispositions below need the specified review. No production/legal compliance claim follows.

Read with [lifecycle](CU-BE-014A.2-LIFECYCLE-CONTRACT.md), [dissolution](CU-BE-014A.2-DISSOLUTION-CONTRACT.md), [security/concurrency](CU-BE-014A.2-SECURITY-CONCURRENCY.md), [schema/API](CU-BE-014A.2-SCHEMA-API-PROPOSAL.md), [decisions/tests](CU-BE-014A.2-DECISIONS-AND-TESTS.md), [decision register](CU-BE-014-DECISION-REGISTER.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md).

## Review revision — 2026-11-07

The owner accepted v0.1 **as an architecture baseline only** and authorized this documentation revision. No implementation/activation is authorized. The mechanics Q-01/Q-02/Q-03/Q-05/Q-06/Q-07/Q-09 and R-01–R-04 are **RECOMMENDED FOR OWNER APPROVAL**, not newly locked. B-01–B-10 and independently approved locked rules remain approved. Q-04/Q-08/Q-11/Q-12/Q-13/Q-14 and C-01–C-08 remain OPEN. [Final bounded A.2-01 specification](CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) controls foundations only; all execution/proof/receipt proposals here belong to later slices.

## Authority and verified baseline

Sources reviewed: [LOCKED-RULES](../governance/LOCKED-RULES.md), [v3.4 chat](../governance/CU-BE-010-CHAT-POLICY-v3.4.md), [v3.5 DM](../governance/CU-BE-011-DM-POLICY-v3.5.md), [v3.6 DM rate](../governance/CU-BE-011-DM-RATE-ADDENDUM-v3.6.md), [secure files](../governance/CU-BE-012-FILE-POLICY-v3.6.md), [moderation/BR-MOD-008](../governance/CU-BE-013-LOCKED-POLICY-v3.7.md), existing domain/OpenAPI contracts, auth/authorization/worker source, Prisma schema and all thirteen migration files. The older [014A candidate specification](CU-BE-014A-IMPLEMENTATION-SPEC.md) remains historical; [A.1's final contract](CU-BE-014A.1-IMPLEMENTATION-CONTRACT.md) controls its four immutable intake operations.

[Migration thirteen](../database/local-migration-13-resumed.md) records 13/13 deployed checksums, 56 models, preserved data/history and a fresh unrestricted 508/508 pass. [Recovery Phase A](../database/recovery-phase-a-validation.md), [Phase B](../database/recovery-phase-b-validation.md), [investigation](../database/local-postgres-recovery-investigation.md) and [stopped preflight](../database/local-migration-13-preflight.md) remain historical evidence. This design does not query the configured database, rerun tests or repeat any migration. Those results are prior evidence.

## Architecture decision proposed for review

Separate **immutable A.1 review receipts**, **A.2 execution intent**, **actual account/workspace state**, **identity proof**, and **committed lifecycle receipts**. A.1 RECEIVED never becomes an execution authorization, cancellation token or background-job command. No existing PrivacyReviewRequest row is updated or linked by inference. ErasureRequest and LegalHold are not repurposed.

Proposed account closure is `User.status=CLOSED` plus database-owned deletedAt and a committed receipt, without deleting User/Profile/content rows. Existing DEACTIVATED supports temporary deactivation. DELETION_PENDING is not reinterpreted as completed closure. Closure is not erasure or an approved perpetual-retention policy. Public presentation is minimized immediately; exact per-field minimization/disposal remains qualified review.

Proposed shared terminal representation is **DISSOLVED plus an immutable unique workspace disposition receipt**, with explicit terminal fences. PERSONAL uses a distinct proposed **PERSONAL_RETIRED** state and closure-linked receipt, not shared dissolution. Selecting these in this design resolves the candidate architecture, not the outstanding approval of terminal PERSONAL behavior or direct legacy source transitions. Unknown/mismatched state or missing receipt denies access and execution.

```mermaid
flowchart TD
  A[ACTIVE customer and live session] --> P[Prepared action and dependency versions]
  P --> V[Purpose-bound independent proof and warning]
  V --> T[Atomic confirm: recheck, fence, audit and receipt]
  P --> C[Verified cancellation before commit]
  T --> D[DEACTIVATED: no normal access]
  D --> R[Separate approved reactivation proof]
  R --> L[ACTIVE; fresh login required]
  T --> X[CLOSED: history restricted; erasure not claimed]
  V --> W[DISSOLVED shared workspace: terminal]
  X --- Q[PERSONAL_RETIRED in the same closure commit]
```

The diagram shows separate action alternatives, not one transaction executing all of them. Shared dissolution never closes an account. Closure never silently dissolves owned shared workspaces; the owner must complete transfer or separate dissolution first.

## Independently deliverable sub-tickets

Identifiers below are planning names, not started tickets or approved implementation scope.

| Slice  | Bounded deliverable                                                                                                             | Dependencies / readiness                                                                                                                |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A.2-01 | Compatibility evaluators/internal projections and exactly three zero-only counters; no enums, receipt models or terminal writer | Final bounded specification linked above; ready for separate synthetic implementation authorization; no production/deployment authority |
| A.2-02 | Typed intent/receipt/audit primitives and proof adapter contract, disabled by default                                           | Synthetic contract ready for review; no real proof issuance until Q-04/C-05/security decisions                                          |
| A.2-03 | Verified deactivation and separate reactivation, no closure/retirement                                                          | Needs approved proof and temporary-owner/work/assistance decisions R-01/R-02; can ship independently of dissolution                     |
| A.2-04 | Ordinary GROUP/BUSINESS dissolution from ACTIVE only                                                                            | Needs Q-01/Q-04–Q-07/Q-11 decisions and complete workspace/worker fences; independent of account closure                                |
| A.2-05 | Deferred ARCHIVED/DELETED dissolution                                                                                           | Outside initial ACTIVE-only recommendation; requires a new explicit decision and separate contract/constraint review                    |
| A.2-06 | PERSONAL retirement plus atomic account soft closure and genuine non-owner departures                                           | Needs Q-03/Q-09/Q-14/C decisions and bounded dependency plan; requires prior transfer/dissolution of all owned shared workspaces        |
| A.2-07 | Operational restore suppression, recovery and rollout drills                                                                    | No real-data enablement before signed policy, least privilege and outside-backup suppression controls; no erasure worker                |

A.2-01 may be implemented only after separate authorization against its final bounded specification; A.2-02 intent/receipt/proof work is excluded from that foundation ticket. Readiness for review is not permission to code in this task. No real-user execution capability is currently release-ready.

## Common access, history and side-effect contracts

At terminal commit, every normal principal loses the relevant access even if historical membership remains ACTIVE. Explicit allowlists replace `status != DELETED` assumptions. Terminal workspace denials apply to owner/admin/member, attachment owners, moderation source readers, background workers and restore paths. Staff authentication remains independent and grants no new content authority.

Account freeze invalidates normal sessions, action tokens, socket leases, queued sends and downloads using current state plus a monotonic authorization generation. Workspace dissolution invalidates only that workspace generation/subscriptions, preserving unrelated sessions/workspaces/accepted eligible DMs. Permission is rechecked at each operation/delivery/chunk. Bytes already sent and accepted external mail cannot be recalled. A realtime invalidation is not device-cache erasure.

No account or workspace lifecycle command deletes files, changes quota, approves assistance, changes task completion evidence, transfers ownership automatically, creates new DM access or enables providers. The account-closure non-owner departure path alone invokes BR-MEMBER-001 where its existing writable-context rules permit. Dissolution and temporary deactivation are not member departures.

## Deployment boundary

Expand-before-enable requires compatible readers and all affected workers deployed first, old binaries drained, raw SQL fences installed/validated and release-generation admission enforced. Enum expansion alone is unsafe because old lifecycle/read code can restore or disclose a new terminal state. A writer remains disabled if any old process, unknown job generation, unreviewed source state or missing proof setting exists. Gate each capability separately; do not combine deployment with activation.

No migration number is assigned here. Preserve all thirteen SQL files unchanged. Future additive migrations must be rehearsed on owned disposable PostgreSQL, including a 13-to-next upgrade, legacy-state preservation and rollback-by-disable (not restoring terminal data or clearing receipts). Configured local deployment needs its own inspection, private backup, actual restore/rehearsal and authorization. Production has independent gates.

## Completion of this design task

Deliverables are these six documents plus decision-register and exit-gate updates. Validation is documentary/static only; the final verification record is in [decisions/tests](CU-BE-014A.2-DECISIONS-AND-TESTS.md). No schema, application, controller, worker, SQL guard, provider or database was changed. No retention, proof freshness, notice, grace or deletion duration was chosen.

## v0.2 outcome boundary

Execution results are a discriminated LifecycleOutcome: ACCOUNT_EFFECT from AccountLifecycleReceipt, WORKSPACE_EFFECT from WorkspaceDispositionReceipt, or CANCELLATION from the immutable terminal operation/audit tuple. A cancellation never claims account access changed or creates an effect receipt. Public generation fields are namespace-specific; there is no generic authorizationGeneration in outcome DTOs. See the revised schema/API for exact branches. A.2-01 creates none of these records or endpoints.
