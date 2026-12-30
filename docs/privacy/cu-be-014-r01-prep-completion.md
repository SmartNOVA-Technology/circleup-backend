# CU-BE-014A.2-R01-PREP — Ownership and deactivation preparation

Implementation 2026-11-07; validation continued 2026-11-08. **Bounded internal preparation implemented; account lifecycle execution is not implemented or authorized.** [Internal/dialog contract](CU-BE-014A.2-R01-PREP-CONTRACT.md), [approved R-01 decision](CU-BE-014-DECISION-REGISTER.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md). This milestone supersedes only the former R-01 shared-owner deactivation-block proposal; no R-02–R-04 or other open decision is implicitly approved.

## Baseline and database protection

Before implementation, repository/source inspection matched **56 models, 517 scalar/enum fields, fourteen unchanged versioned migration SQL hashes, 158 business + 2 liveness registrations** and the accepted [685-test / migration-fourteen completion evidence](../database/local-migration-14-completion.md). Baseline checksums were captured before changes. The last accepted configured cluster is **7700377417857826854**, PostgreSQL 17.7, fourteen applied checksum-matched versions; this preparation operation **did not connect to that database** and makes no fresh live identity/availability claim.

No Prisma model, field, enum, migration SQL, counter, lifecycle status, proof/grant/policy snapshot/receipt or persistent choice record was added or changed. All synthetic fixtures/migrations/tests use a separate operation-owned PostgreSQL 17.7 container, new labelled volume, random loopback port and per-suite unique disposable database. The corrected permanent-server observer verifies final process/initialization and stable independent authenticated identity. The original volume is never mounted. Configured DB, recovery service/configuration/networking, archives and earlier retained resources remain untouched.

## Implementation and reuse

`OwnershipDependenciesService.assess(CustomerContext, {proposals?})` returns the current subject's complete owned GROUP/BUSINESS metadata and optional proposed-recipient eligibility. There is no subject-user input, controller, public DTO or Socket.IO event. Unknown keys, malformed UUIDs and duplicate per-workspace proposals are rejected. Foreign workspace proposals are scoped not-found before recipient lookup.

Each assessment uses authoritative transaction-local state, current eligible verified ACTIVE customer and live session/family, existing A.2-01 admission with compatibility reads disabled, current owner pointer plus ACTIVE OWNER membership, and positive supported-state checks. Locks follow User first and sorted workspace UUID order. RepeatableRead reads are retried only for the existing serialization/deadlock classes, with the established three-attempt/5 s wait/15 s transaction pattern. No timing policy is widened.

The service delegates to new **read-only helpers in the existing OwnershipService**, reusing WorkspaceAccess.actor/scope/shared/role and eligibleMember. The existing initiate/accept/cancel service prefix, excluding only the new imports/helpers, was reconstructed and verified byte-identical to its preimplementation hash. Existing consent, expiry, lazy-expiration writes, transfer endpoints, audits/events and atomic one-OWNER finalization are unchanged. No parallel transfer system is introduced.

`assess` returns only own workspace name/type/state/version, current ownership, minimized pending-transfer state, candidate eligibility booleans and future retain/transfer disclosures. No recipient identity is echoed and no email/profile/credential, staff data or inactivity reason is exposed. PERSONAL is excluded. ARCHIVED/DELETED ownership is accurately reported for the eligible current owner without restoring/unarchiving or enabling transfer initiation. Unknown/future terminal states deny. ARCHIVED/DELETED proposals return ineligible without invoking recipient lookup, matching the existing ACTIVE transfer context gate; integration spies verify both paths.

`transfer(context, workspaceId, transferId)` assesses only the subject's own outgoing transfer under existing ordinary workspace read scope. Current ownership is independent of historical acceptance: a completed transfer may remove a dependency, but if ownership returns later, the dependency exists again. Former owners do not gain deleted-workspace content/history access from this helper.

“Read-only” means no business-record mutations. Authorization/advisory/row locks require an ordinary transaction rather than SET TRANSACTION READ ONLY. No INSERT/UPDATE/DELETE, audit or notification call is made by preparation. Whole-public-table fingerprint comparisons demonstrate zero mutation across assessment calls, including session/account/generation/role state, request/audit/outbox rows and migration history.

## R-01 product approval and future contract

Decision register now records **R-01 — APPROVED BY PRODUCT OWNER, 2026-11-07**:

- Per owned shared workspace, future temporary deactivation may use an accepted explicit transfer or retain ownership; choices are independent.
- Unaccepted, cancelled, expired or refused requests are not completion. No auto-promotion or owner reassignment.
- Retained OWNER is unavailable while inactive; ADMINs/MEMBERs keep existing powers. Re-entry requires separately verified eligible reactivation, without old-session resurrection.
- Permanent closure still requires accepted ownership resolution or separately confirmed dissolution; PERSONAL/privacy/identity rules remain intact.

The [internal contract](CU-BE-014A.2-R01-PREP-CONTRACT.md) includes the exact future dialog title/explanation, each row/choice/warning, existing endpoint integration, stale/concurrent/expiry/cancellation/refusal handling and mandatory future final-transaction recheck. No assessment is a grant to deactivate. Every result says executionEnabled=false, requiresFinalTransactionRecheck=true; dependency assessments also say deactivationAuthorized=false. No choice is persisted or signed as policy/proof.

**Existing decline limitation is explicit:** TransferStatus has PENDING/ACCEPTED/CANCELLED/EXPIRED and no recipient-decline endpoint. No DECLINED enum/API or automatic refusal→cancellation mapping was invented. Unit tests refuse unknown DECLINED state, and PostgreSQL/HTTP tests prove a decline path is unregistered, leaves PENDING intact and cannot finalize ownership. A future recipient-decline capability needs separate approval. Preparation remains complete within the expressly required unchanged-workflow boundary.

R-01 precedence notes reconcile the lifecycle/dissolution/schema design documents without changing their unimplemented execution/API proposals. All other Q/R/C approvals retain their existing status. Historical register/gate entries are preserved below the new current status.

## Actual validation results

Final unrestricted `npm run test:all` on the final application/test revision: **743/743 passed, zero failures/skips**, across all seventeen summary groups (**260 unit + 483 PostgreSQL cases**). This preserves all **685** baseline cases and adds **58** (**35 unit + 23 PostgreSQL**). All existing suites, including secure files, moderation, timestamp boundaries, privacy intake and A.2-01 foundations, executed. This final pass is distinct from the preceding-revision pass and both unsuccessful invocations recorded below; it does not erase their evidence or establish unrestricted repeatability across host sleep.

| Executed validation                                                        | Actual result                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focused R-01 unit / PostgreSQL after final authorization refinement        | **35/35 + 23/23**, zero failed/skipped                                                                                                                                                        |
| Final unrestricted `npm run test:all`                                      | **743/743**, zero failed/skipped                                                                                                                                                              |
| Disposable migration deployments, status, supported drift, repeated deploy | PASS through all fourteen versions; no new migration; supported drift empty and redeployment no-op                                                                                            |
| `npm run prisma:validate` / `npm run prisma:generate`                      | PASS, pinned Prisma **7.10.1**                                                                                                                                                                |
| `npm run typecheck` / `npm run build`                                      | PASS                                                                                                                                                                                          |
| `npm run lint` / `npm run format:check`                                    | PASS                                                                                                                                                                                          |
| `npm run openapi:generate` / `npm run openapi:validate`                    | PASS; **158 business + 2 liveness** registrations                                                                                                                                             |
| `npm run socket:validate`                                                  | PASS                                                                                                                                                                                          |
| `git diff --check`                                                         | PASS                                                                                                                                                                                          |
| Protected source / public artifact hashes                                  | **56 models / 517 scalar-enum fields / 14 migration SQL files** unchanged; all **26 public REST/Socket contract artifacts** byte-unchanged; dependencies, lockfile and LOCKED-RULES unchanged |
| Configured database validation or deployment                               | **Not run or requested**; no connection, fixtures, migration or status/drift claim for that target in this operation                                                                          |

After validation, ownership labels and the sole mount were checked before removing **only this operation's disposable container/volume**, including any interrupted synthetic database remnants. Prior recovery services, retained resources and backup evidence were not touched. Private failed logs, latest statuses, failure records, clock/power-event evidence, protected hashes and regression totals remain outside Git. Configured environment bytes match the accepted baseline; actual environment validation confirms compatibility reads, privacy intake and file storage remain default-false. No persistent power preference changed; process-scoped idle-sleep assertions end with their validation processes.

### Focused coverage

**35 unit cases passed**: both shared kinds and every supported workspace state; PERSONAL/future/unknown-state refusal; existing transfer state classification; exact expiry boundary; accepted history after expiry; unapproved DECLINED/REJECTED states; contradictory/malformed evidence; input/subject spoofing, duplicates and staff-shaped context rejection.

**23 PostgreSQL integration cases passed**, covering no shared ownership/PERSONAL exclusion; one GROUP and multiple GROUP/BUSINESS rows; independent proposals; retain without role mutation; pending/expired/cancelled/accepted transfer state; absent decline API; inactive/self/nonmember/removed recipient rejection with minimized output; archive/delete preservation; cross-account/foreign IDs/session-family tampering; independent same-email staff and management JWT refusal; revoked/inactive customers; complete table no-mutation fingerprints; ownership returned after completion; stale assessments and actual concurrent acceptance.

The deterministic concurrency test pauses an assessment before its workspace lock, commits an actual recipient acceptance, then resumes. PostgreSQL aborts the stale RepeatableRead read; the service retries and returns a fresh complete empty dependency set in exactly two attempts. No guard or clock is disabled and no broad timing tolerance is added. Existing SQL still proves exactly one ACTIVE OWNER after the race.

### Preserved first focused failure

First focused run: **35 unit passed; 20 PostgreSQL passed / one failed**. The same-email staff fixture tried to insert an incomplete ACTIVE staff row; existing `staff_active_setup_complete` correctly rejected it. Only the synthetic fixture was corrected with existing valid verification/MFA enrollment/password-setup metadata. No SQL guard, authentication rule or timeout changed. Two further history/concurrency cases were then added. The subsequent focused run passed **35+23**, zero failed/skipped. Failed logs and manifest failure records are retained privately; per-command status files describe the latest attempt.

### Preserved intermediate unrestricted failure

An initial unrestricted run passed **743/743** on the preceding revision. The final authorization refinement then made ARCHIVED/DELETED proposals ineligible before recipient lookup; strengthened existing integration tests passed **35+23**. The next unrestricted run stopped in the unchanged secure-file suite: **513 passed / 2 failed**, with **228 later cases unexecuted**, rather than a complete regression pass. The BUSINESS history test exceeded its existing 5,000 ms deadline (reported case duration 27,704 ms); the subsequent DM attachment test observed SCANNING instead of READY. Secure-file source, fixtures, timeouts, scan budgets and guards were not changed. Logs/statuses are retained privately. A timeout can leave asynchronous test work or queued/retry scan jobs affecting subsequent assertions; that is a possible explanation, not a proven historical cause. No captured job-state evidence establishes the exact cause of either failure.

Unchanged isolated secure-file replay: **64/64 passed**, zero failed/skipped, test duration **43.45 s** (whole migration/runner operation 51.34 s). A private external sampler on the operation-owned PostgreSQL server collected **104** latency-bracketed clock samples during that replay: zero query errors, maximum round trip **26.18 ms**, maximum absolute host wall-versus-monotonic elapsed discrepancy **0.94 ms**, database-minus-host-midpoint estimate **−1.24 to +12.24 ms**. These are replay measurements with latency uncertainty, not proof about the failed run or a clock adjustment. No system/database clock, timeout, assertion, fixture or secure-file implementation changed. Historical stall/cascade cause remains unestablished; do not describe test repeatability or timing risk as resolved solely because a replay passes.

### Host-sleep interruption and controlled validation continuation

A further unchanged unrestricted invocation completed **451 cases before secure-file tests** but did not finish: partial secure-file output reported **nine failures** and a **3,404,098 ms** duration, without a final suite summary. The private harness returned **ETIMEDOUT / SIGTERM** at its unchanged 30-minute limit after execution resumed. Later suites did not execute; no 743-case pass is attributed to that invocation.

Read-only macOS power logs establish actual Sleep/Wake events overlapping validation: **2026-11-07 14:48:10 → 14:48:38 −0800** during the earlier secure-file failure, and **14:53:55 −0800 Sleep** during the subsequent interrupted invocation, followed by repeated overnight Sleep/DarkWake activity. Only actual event types were retained; “Wake Requests” records are excluded. This establishes an environmental sleep interruption, rather than proving any migration or R-01 application defect. It does not independently establish the precise cause of every later scan-state assertion or resolve older clock-skew findings.

Before continuation, read-only checks reidentified the same operation-owned cluster, sole owned volume and loopback mapping, with no other client connections. No configured application database was contacted. A **process-scoped `caffeinate -i -w` idle-sleep assertion** was attached only to the final regression runner and expires when that process ends; tooling validation used the same temporary process scope. No persistent power preference, system/database clock, Docker configuration, SQL guard, test deadline or assertion changed. Forced/manual sleep remains outside that idle-only safeguard.

## Remaining boundaries and recommendation

No deactivation/reactivation/closure/dissolution, lifecycle proof/receipt, generation advancement, new session/token revocation, role promotion, task/assistance cleanup, file/quota/presentation policy, new staff power, provider or frontend is implemented. Compatibility reads stay default-false and real privacy intake/providers stay disabled; the configured environment was not changed. Existing public transfer endpoints remain the only transfer execution mechanism.

R-02–R-04, applicable C-01–C-08/Q proof/staff/privacy/capacity subdecisions, final lifecycle execution transactions, legal/notice/retention/hold/backup and production security/operations/provider/consumer gates remain open. Large ownership sets still need Q-11 capacity review before execution; preparation does not silently truncate or mint partial authority. Existing nine-moderate tooling/historical ten-entry evidence remains tracked; no dependency/lockfile update is performed or fresh audit claim inferred from this ticket.

The bounded implementation is **ready for code/development review** with the recorded host-sleep/test-stability limitation. Recommend review of this **non-executing R-01 preparation only**. It is not completed deactivation or approval to begin A.2-02. No configured database migration or next milestone follows automatically.

## Exact operation-changed files

Reviewable repository files relative to the captured starting tree; generated outputs and ignored private operation tooling are excluded.

- `docs/governance/BACKEND-EXIT-GATES.md`
- `docs/privacy/CU-BE-014-DECISION-REGISTER.md`
- `docs/privacy/CU-BE-014A.2-DISSOLUTION-CONTRACT.md`
- `docs/privacy/CU-BE-014A.2-LIFECYCLE-CONTRACT.md`
- `docs/privacy/CU-BE-014A.2-R01-PREP-CONTRACT.md`
- `docs/privacy/CU-BE-014A.2-SCHEMA-API-PROPOSAL.md`
- `docs/privacy/cu-be-014-r01-prep-completion.md`
- `scripts/database/run-all-tests.mjs`
- `scripts/database/run-domain-tests.mjs`
- `src/modules/workspaces/ownership-dependencies.service.ts`
- `src/modules/workspaces/ownership-preparation.ts`
- `src/modules/workspaces/ownership.service.ts`
- `src/modules/workspaces/workspaces.module.ts`
- `test/ownership-preparation.e2e.test.js`
- `test/ownership-preparation.unit.test.js`
