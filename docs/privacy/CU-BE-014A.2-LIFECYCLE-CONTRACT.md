# CU-BE-014A.2 — Customer lifecycle contract

Design v0.2, 2026-11-07 (v0.1 architecture baseline accepted). **Proposed execution contract for review, not implemented.** [Approved B directions and Q/C decisions](CU-BE-014-DECISION-REGISTER.md) control. See [security](CU-BE-014A.2-SECURITY-CONCURRENCY.md), [schema/API](CU-BE-014A.2-SCHEMA-API-PROPOSAL.md) and [decision/test gates](CU-BE-014A.2-DECISIONS-AND-TESTS.md).

## Current R-01 precedence — 2026-11-07

The R-01 approval below and current decision register supersede historical R-01 recommendation references in the v0.2 review header only. Other Q/R/C decisions keep their existing approval status. This is preparation, not lifecycle execution authorization.

## Review revision — 2026-11-07

The owner accepted v0.1 **as an architecture baseline only** and authorized this documentation revision. No implementation/activation is authorized. The mechanics Q-01/Q-02/Q-03/Q-05/Q-06/Q-07/Q-09 and R-01–R-04 are **RECOMMENDED FOR OWNER APPROVAL**, not newly locked. B-01–B-10 and independently approved locked rules remain approved. Q-04/Q-08/Q-11/Q-12/Q-13/Q-14 and C-01–C-08 remain OPEN. [Final bounded A.2-01 specification](CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) controls foundations only; all execution/proof/receipt proposals here belong to later slices.

## Separate state machines

A.1 PrivacyReviewRequest stays immutable RECEIVED/version 1. Proposed A.2 LifecycleOperation has PREPARED → COMMITTED or PREPARED → CANCELLED, immutable intent and version 1 → 2. There is no EXECUTING state or partial multi-commit account freeze in this proposal. A committed receipt describes an actual transaction, not legal completion. Errors do not mutate an operation into a false terminal outcome.

| Source                                                                                       | Requested action         | Proposed destination / conditions                                                                                                                 |
| -------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACTIVE, verified, not deleted                                                                | DEACTIVATE               | DEACTIVATED; deletedAt stays null; new account receipt and authorization generation; temporary dependency policy must be approved                 |
| DEACTIVATED from a verified supported transition                                             | REACTIVATE               | ACTIVE only after separate purpose-bound inactive-subject proof, restrictions check and exact lifecycle version; no normal session returned       |
| ACTIVE, verified, not deleted                                                                | CLOSE_ACCOUNT            | New CLOSED plus deletedAt; all shared owner dependencies already resolved; PERSONAL retirement and genuine non-owner departures commit atomically |
| PENDING_VERIFICATION, SUSPENDED, DELETION_PENDING, CLOSED, inconsistent/unknown legacy state | Any normal A.2 execution | Deny; no reset-password, verification, staff or reactivation bypass                                                                               |
| ACTIVE with an old deactivation receipt                                                      | REACTIVATE               | No new state change; only the exact original operation replay may return its committed receipt under its restricted receipt authority             |

DELETION_PENDING is existing storage, not proof that consent/closure/erasure happened. Legacy DEACTIVATED records without authoritative receipt/proof provenance cannot be fabricated into supported reactivation. Review them separately; deny execution until reconciled. Existing registration/email verification remains a distinct authorized ACTIVE transition and still creates exactly one PERSONAL workspace.

## Temporary deactivation

Approved: separate verified deactivation/reactivation and no automatic session resurrection. Proposed execution:

1. Prepare a self-scoped action while ACTIVE; record exact lifecycle version, warning/policy and dependency digest. Preparing does not change status or stop access.
2. Independently prove the action using the reviewed mechanism. At confirm, lock/recheck user, bound live session, action/proof versions and affected contexts.
3. Set DEACTIVATED, increment lifecycle version and authorization generation, revoke every unrevoked customer session and unconsumed customer action token, append immutable receipt/audit and token-free control outbox. All changes commit together.
4. Deny normal HTTP, refresh/login, socket/replay, file operations and DM eligibility. Preserve User/Profile, PERSONAL workspace, memberships, ownership, completed tasks, comments and file accounting; do not mark membership REMOVED as a proxy for account inactivity.

**R-01 — APPROVED BY PRODUCT OWNER, 2026-11-07.** Temporary personal-account deactivation may retain shared GROUP/BUSINESS ownership. Offer optional per-workspace existing transfer with committed explicit recipient acceptance, or continue without transfer. ADMIN/MEMBER capabilities remain unchanged, no automatic promotion, OWNER-only functions unavailable during inactivity, and eligible access returns only after separately verified reactivation without old-session resurrection. The former shared-owner block recommendation is superseded only for temporary deactivation; permanent closure still requires accepted transfer or separately confirmed dissolution. [Current non-executing preparation/dialog contract](CU-BE-014A.2-R01-PREP-CONTRACT.md). No execution, new status or proof authority is implemented by this product decision; R-02–R-04 and all remaining unapproved policies stay open.

**R-02 — unfinished work and consent timers need product choice.** Recommendation: keep assignments/collaborator history because there is no departure; prevent new assignment to an inactive customer. Cancel pending assistance involving the subject only in currently writable contexts before freeze, with transactional audits; frozen pending rows remain historically intact and generation-ineligible. Approved/terminal assistance stays historical. Reactivation must not make a stale pre-freeze timer approve automatically. If this disposition is not approved, this execution slice stays disabled; do not silently apply BR-MEMBER-001 or resume timers. Mutation/restore paths must reconcile inactive assignments under existing rules before reopening work.

PERSONAL is temporarily inaccessible through account eligibility but not retired by deactivation. Reactivation can restore ordinary eligibility to its unchanged nonterminal context; it cannot resurrect dissolved or retired resources, removed memberships, expired invitations or revoked tokens.

## Verified reactivation

Normal CustomerGuard remains ACTIVE-only. A new restricted bootstrap challenge may identify a previously deactivated account without authenticating a customer session. A verified challenge binds immutable subject ID, operation, source lifecycle version, credential/auth generation, purpose and approved method/policy. Email text or knowledge of a UUID alone is not identity proof; current normalized email lookup is not historical-contact authority.

Under user lock, recheck that the only supported inactivity reason is the exact eligible deactivation. SUSPENDED/deleted/closed/unknown restriction states and any unresolved review deny. Commit ACTIVE, increment lifecycle version/generation, immutable receipt and audit; keep all old sessions/tokens revoked. Require a **new ordinary login after commit**, with normal credential/session policy. Do not mint a dashboard/access/refresh token from the lifecycle grant. A password-reset proof, workspace invitation or management MFA proof is never a reactivation proof.

Lost factors/contact change, restricted accounts and inactive-subject rights need Q-04/C-05/security review. Until approved, no email-only recovery or support override is available.

## Soft account closure and PERSONAL retirement

Approved architecture: soft closure and preservation of necessary history, not unconditional permanent PII retention or executed erasure. Proposed preconditions are evaluated again at commit, not trusted from A.1 dependency booleans:

- ACTIVE verified subject, live bound session, independent closure proof and explicit warning.
- No owned nonterminal GROUP/BUSINESS workspace, regardless of ACTIVE/ARCHIVED/DELETED state. A PENDING transfer is insufficient; recipient acceptance must already have committed, or a separate dissolution must already be terminal with a valid receipt. Preserve terminal ownership references.
- Exact PERSONAL workspace identity and lifecycle/version verified. No second PERSONAL creation, shared transfer, merge or ordinary delete/restore shortcut.
- Complete subject membership/dependency set and capacity bound approved. Unknown source state, unsupported legal constraint or too-large atomic plan blocks execution with generic REVIEW_REQUIRED; it does not authorize partial cleanup or hidden hold disclosure.

Proposed single closure transaction: lock subject and discovered affected workspace set; re-read the set and abort if it changed; remove only genuine non-owner memberships in ACTIVE shared workspaces, applying existing BR-MEMBER-001; retain frozen/terminal memberships as historical rows; retire PERSONAL with its linked disposition receipt; set CLOSED/deletedAt; increment lifecycle/auth generations; revoke sessions/action tokens; write account receipt, safe audits and outbox. No external I/O occurs inside the transaction. A legal hold preserves evidence; it does not itself grant normal/staff access or automatically approve a new prohibition on soft closure. Any unresolved preservation/policy conflict requires a generic review outcome and qualified decision, never a disclosed hold reason or invented legal exemption. There is no period in which a closed customer still owns an operational shared workspace or a partial closure reports success.

Exact closure membership disposition: ACTIVE shared workspace plus ACTIVE non-owner membership uses the existing departure cleanup; ARCHIVED/DELETED shared workspace memberships remain unchanged with their frozen child history; DISSOLVED memberships remain historical; already REMOVED membership stays unchanged. Global CLOSED eligibility denies the subject in every case, including if another owner later restores an ordinary archived/deleted workspace. That restoration must not re-admit the closed subject or revive stale unfinished assignments/assistance. No lifecycle-only permission to rewrite frozen memberships is inferred. Owned nonterminal shared workspaces still block closure in every source state.

BR-MEMBER-001 on genuine non-owner departures: nondeleted TODO/IN_PROGRESS tasks in writable plans unassign and remain/reset TODO; completed tasks retain assignee/completedAt/status, including legacy NULL completedAt; archived/deleted plans and soft-deleted tasks stay untouched. Deactivate active collaborators only where permitted, cancel eligible live assistance and pending transfers under existing rules, retain creator/comments/audits and record assignment/status changes. Terminal workspaces are already fenced and are not reopened for cleanup. Closure cannot be used as a blanket context-guard exception.

Initial PERSONAL source-state proposal is ACTIVE only with the one verified owner/membership and no contradictory terminal evidence. Legacy ARCHIVED/DELETED PERSONAL rows, missing PERSONAL, an already-retired workspace with an ACTIVE account, or unknown disposition history block closure for review; do not restore, create a replacement or guess prior retirement. Broader source-state support requires a separate reviewed Q-03 decision.

**PERSONAL recommendation requiring Q-03 approval:** distinct PERSONAL_RETIRED plus immutable disposition receipt, private to closure execution; retain original owner/membership, timestamps and child lifecycle. No normal read/write/restore afterwards, including after account-request cancellation or any exceptional account recovery. Only a separately approved future recovery contract could change that; ordinary reactivation supports DEACTIVATED only. This recommendation must not be treated as approval that PERSONAL retirement is irrevocable in every legal/recovery scenario.

## Identity presentation, files and DMs

Immediate normal projections for CLOSED or deleted users suppress display names/avatar/private Profile fields and use a fixed nonidentifying label where necessary. Preserve UUID/FK actor separation. Do not merge all closed customers into one actor or expose original contacts as a history label. DEACTIVATED presentation is R-03: recommend a generic unavailable label without publishing reason, but this is not an approved global profile-redaction rule yet. Exact aliases, identifier minimization, email-reuse/tombstone/password strategy and disposal need Q-14/C-02/C-04 approval. User emailNormalized/passwordHash remain required fields; no invented replacement address or claim that stable UUIDs are anonymous.

Workspace dissolution alone preserves accepted eligible DM continuation. Account deactivation/closure denies existing DM reads/writes/files when either participant is ineligible; no survivor-read-only exception, participant replacement or automatic conversation reopening. Block/consent/hiding/report restrictions remain. Rejoining/reactivation does not undo sticky blocking/closure rules.

Files remain private, charged and subject to current CLEAN/READY and contextual authorization. No quota refund, object deletion, scanner override, new preview or ownership reassignment follows from closure/retirement. Other members retain only their existing permitted access in independent nonterminal contexts; uploader closure must not be turned into either an unapproved blanket purge or a new content grant. Exact uploader-status dependency is specified by existing file-context rules and needs R-04 test/review rather than a blanket “all files survive visibly” promise.

## Confirmation, cancellation and projected results

Verified cancellation applies only to PREPARED A.2 operations before their terminal commit, subject to current restrictions and a purpose-specific cancellation proof. It increments operation version once, audits and creates no account/workspace side effect. Same key/same intent replay returns the same immutable cancellation outcome under valid restricted read authority; changed intent/version conflicts. Cancellation racing confirmation has one winner under the operation/user/workspace locks.

After COMMITTED: deactivation requires a new separate reactivation action; dissolution has no ordinary reversal; closure/PERSONAL post-commit recovery remains unapproved and denied. No arbitrary grace period, scheduled irreversible purge or cancellation endpoint for immutable A.1 receipts is introduced. A closure request cannot undo earlier independently committed dissolution even if closure preparation is cancelled.

ACCOUNT_EFFECT alone may state “Account access changed. Required history is preserved subject to approved privacy policy; no physical erasure has been performed.” WORKSPACE_EFFECT describes only the workspace effect. CANCELLATION states “Prepared action cancelled. No account or workspace lifecycle effect was performed by this operation.” It attests no current account/workspace state and has no account/workspace effect receipt or generation fields. All branches carry erasurePerformed:false; none claims legal completion. Proof-only receipt reads are minimal and finite-policy-bound; they are not normal inactive-account access. No sensitive blocker detail, hold reason, counterpart PII or workspace roster is disclosed.

## Immutable cancellation and generation contract

A later CANCEL command atomically stores LifecycleOperation.state=CANCELLED/version=2, resolvedAt, terminalAuditId, terminalProofGrantId and terminalClientActionDigest. The exact audit tuple is defined in the revised schema/API contract (LIFECYCLE_OPERATION_CANCELLED, self-intent scope, no effect receipt). These values form the immutable cancellation outcome; its cancellationOutcomeId is operation.id, not an AccountLifecycleReceipt/WorkspaceDispositionReceipt identifier. A deferred guard requires the exact cancellation audit/proof tuple and absence of any effect receipt for that operation. No User/Workspace status, lifecycle version, authorization generation, session, task or file change is attributable to cancellation. An audit/tuple mismatch rolls back cancellation.

Account effects expose accountAuthorizationGeneration and accountLifecycleVersion. Workspace effects expose workspaceAuthorizationGeneration and workspaceVersion. The same decimal value in different namespaces is not interchangeable. A consumed grant cannot authorize a new effect; exact outcome replay is a read after current scope, winning terminal proof identity, expiry/revocation and approved finite receipt-read policy checks. An expired/revoked grant authorizes neither effect nor restricted outcome read. Inactive retrieval stays blocked until Q-04/C-05 approval and configured finite policy; normal CustomerGuard remains ACTIVE-only. Proof methods/durations remain unconfigured. A.2-01 implements none of this execution machinery.
