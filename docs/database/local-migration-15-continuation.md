# Migration fifteen — applied; post-deployment regression blocked

2026-11-08. **MIGRATION FIFTEEN APPLIED AND SCHEMA/DATA VERIFIED; COMPLETE REGRESSION ACCEPTANCE NOT ACHIEVED.** The narrow projection correction, fresh original-target preflight, private backup, actual restore, two rehearsals and conditional deployment passed. The unrestricted regression then failed one management-auth deadline; the operation stopped without repair, regression retry, timeout change or deployment retry. [Original stopped preflight](local-migration-15-preflight.md), [accepted migration fourteen](local-migration-14-completion.md), [approved decline implementation](../workspaces/cu-be-ownership-decline-001-completion.md), [exit gates](../governance/BACKEND-EXIT-GATES.md).

## Exact correction and evidence contract

The old preflight compared fingerprint payloads with different column lists: accepted fourteen evidence retained pre-fourteen row projections, while its catalog already described the three new foundation fields. No source-row repair was required or performed.

New **CU-M15-PROJECTION/1** is implemented by [fingerprint-projection.mjs](../../scripts/database/fingerprint-projection.mjs). Its manifest binds the complete accepted baseline, identity, history and catalog with SHA-256 and enumerates every table's exact ordered historical and complete current column descriptors. Selected identities, types, defaults, nullability and all captured attributes must match. Only User.lifecycleVersion, User.authorizationGeneration and Workspace.authorizationGeneration have the explicitly specified fourteen-foundation treatment; there is no global ignore-column rule.

The actual SQL collector captures historical/full named projections and actual per-field foundation value counts in one REPEATABLE READ READ ONLY transaction. Historical payloads must match the original baseline. Full-field payloads must match the independently captured complete current snapshot. For unchanged projections the two payloads must match directly; all three additional fields require complete scanned-row coverage and zero invalid (including NULL/nonzero) values. The complete current catalog, every column and both validated zero CHECKs are checked independently even for empty tables. Contradictory descriptor/count/coverage/catalog mirrors, different history, foreign baseline/manifest or unknown schema changes fail closed.

The accepted snapshot has one additional explicit format relationship: legacy index records omit indislive, while the enriched catalog and indexState store it. The adapter matches each index by table/name, requires unique complete state coverage, cross-checks ready/valid flags, and reconstructs the exact enriched row using the separately captured live flag. It neither drops that flag nor ignores any catalog difference. **The six existing exact CHECK-rendering rules are byte-unchanged; no additional normalization or exception was introduced.**

## Focused tests and preserved authoring attempts

- **33 unit cases passed** against the actual adapter: identical/empty/populated rows, exact projections, genuine mutation, added rows, invalid/nonzero/unscanned fields, missing/altered historical columns/type/defaults, unexpected columns, missing/modified zero CHECKs, changed indexes/triggers/ACLs/history, reordered descriptors, foreign/rebound manifests and contradictory metadata, including explicit index-state relationships.
- **Four actual PostgreSQL cases passed** on an owned fourteen-migration database: populated historical/full capture and native zeros; real stored-value mutation refusal; independent native nonzero/NULL rejections without guard bypass; reordered real descriptors/foreign manifest refusal. That specialized runner subsequently deploys fifteen and checks status/empty supported drift/repeat no-op. All 794 previous tests remain registered; these add **37**, for **831 expected** unrestricted cases.
- Initial unit authoring: **29 passed/1 failed** because the “new row” fixture mistakenly began populated and set its count to the same value. It was corrected to start empty; the assertion remained strict.
- First PostgreSQL authoring invocation: **30 unit passed; 0 PostgreSQL passed/4 failed** because the fixture collector used pg_get_constraintdef without the existing pretty-print flag. The fixture now uses the same explicit true flag as accepted capture; no CHECK expression is normalized.
- Next invocation: **30 unit + 4 PostgreSQL passed**, but manifest validation of the real saved baseline exposed the legacy/enriched index representation described above. The exact relationship and three positive/negative regressions were added; final **33+4** passed before the first fresh configured-target connection.

All authoring failure records/logs are retained. These were checker/test development before fresh target safety preflight; no configured-target mutation or database repair followed them; only the authorized checker/fixture corrections were made before fresh preflight. The original stopped operation/report/snapshots remain unchanged.

## Fresh original-target identification

| Item                | Fresh result                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment         | NODE_ENV **development**; localhost:5432 database/role **circleup**                                                                               |
| PostgreSQL identity | **17.7 (Debian 17.7-3.pgdg12+1)**, not in recovery; original cluster **7700377417857826854**                                                      |
| Docker identity     | Exact accepted desktop-linux local context/daemon, recovery container ID/Image/Config/HostConfig/Mounts and sole original-volume consumer         |
| Image               | Exact approved **postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd** / recorded image ID                           |
| Volume/listener     | Original external **circleup-backend_postgres_data**, accepted labels/creation/mountpoint; **127.0.0.1:5432** publication and host listener       |
| Activity            | Zero other original-cluster client backends; no matching repository application/worker/supervisor; no unexpected running Docker service           |
| Files/history       | Exactly fifteen SQL files; original fourteen complete/checksum-matched rows; fifteen sole pending version; every protected old SQL hash unchanged |
| Projection result   | **CU-M15-PROJECTION/1 PASS**, all **56** historical row projections and full current fields covered; complete fourteen catalog/history preserved  |
| Activation          | Compatibility reads, real privacy intake, storage/scanning/email/bootstrap disabled; delivery gateways unconfigured                               |

Fresh source contained **one application row**; User/Workspace were empty. Populated foundation-field correctness was independently exercised on disposable PostgreSQL, not inferred solely from these empty source tables. Full accepted metadata and actual current values were required by the checker. No staging/production inference relied only on DATABASE_URL.

## Fresh backup and actual restore

A new custom-format archive was created only after fresh preflight passed. **335,140 bytes**, PGDMP header and complete listing; **57 table-data entries** cover 56 application tables plus migration history. SHA-256:

`43e85103d04afa38272a9e392aa4cbe0a3f2976c80edf23d106c51af1d9cc820`

Current-user custody is verified: private directory **0700**, files **0600**, outside Git. The checksum, header, size and custody were rechecked before deployment and after the regression stop. No private paths, credentials or row contents are published.

The archive was **actually restored with owners/ACLs retained** into an owned PostgreSQL 17.7 permanent server. Original volume was never mounted there. All full-field application fingerprints, complete fourteen-row history and the entire captured logical catalog matched under only the six already approved exact CHECK pairs. A backup listing was not substituted for restoration. Source projection/catalog/data/history checks remained unchanged after restoration.

## Rehearsals, SQL-only guards and compatibility

The restored fourteen database received only unchanged migration fifteen. A separate empty reference independently received all fifteen versions. Complete catalogs agree under the existing six rules; status/empty Prisma-supported drift/redeploy no-op/read-only Prisma **7.10.1** adapter pass on both.

Exactly the approved delta:

1. Append **DECLINED** to TransferStatus, retaining all four old labels/order.
2. Install the reviewed decline-only extension of guard_ownership_transfer_history; deployed body matches the approved source.
3. Add exactly **ownership_declined_delete_guard**, enabled on OwnershipTransfer with its reviewed predicate and existing history function; new comment metadata is NULL.

No new model/table/column/index/FK/privilege or historical-row/timestamp backfill. Complete before/after data and original fourteen history rows are identical. Same-database comparison retains every existing raw trigger name/definition and all captured metadata exactly. Across independently created databases, internal generated names/definitions are represented by owning constraint, handler/schema/signature, type, arguments, qualifier, referenced table, enabled/deferral flags and constraint metadata; all other fields remain exact. User trigger definitions remain raw/exact across targets too. This is not a generic restore-comparator relaxation.

**14 native invalid writes were rejected** on the disposable reference: direct DECLINED insert, expired/ineligible/removed/archived/current-owner-invalid transition, duplicate pending, terminal reopening/accept/cancel/expiry rewrite, expiry evidence mutation, physical decline deletion and extra owner. A valid native decline preserved owner/recipient roles; all probe rows rolled back, no guard disabled. Application-level recipient authorization remains independently covered by the accepted HTTP tests, not inferred as a SQL session-identity check.

Compatibility was tested on independent synthetic databases before fresh preflight, then repeated against the restored/reference pair:

- Current schema-fourteen admission succeeds, but the actual decline controller-to-service path rejects missing enum/delete protections with **503** for a verified active synthetic customer context. Fixtures are removed and full restored data preservation is rechecked; no HTTP listener is opened for this probe.
- Pre-decline closed policy is reconstructed to its captured old source hash; worker implementation matches its old source hash. Processing the new synthetic event through that reconstructed worker produces **DEAD / UNSUPPORTED_EVENT**, not safe delivery. Current policy explicitly recognizes it and uses WORKSPACE_NOTICE; external send count **0**.
- Current full Nest initialization succeeds on disposable schema fifteen without a listener, provider/intake activation or background worker loop.
- Configured source rollout is **schema first** with application/workers kept stopped. Do not restart old workers against the new event contract. No configured application or worker was started here.

## Conditional configured deployment and final read-only verification

All preceding gates passed. Immediately before deployment, source identity/provenance/activity, versioned projections, complete catalog/data/history, all SQL hashes, raw original guards, owned-server identity and verified backup were rechecked. Migration fifteen SHA-256:

`f656e3794c8452a83a39fd38a7bdd4d6e578f810420cb4aa6b21e7ef2d8efe75`

**One Prisma Migrate Deploy invocation applied only migration fifteen.** Post-deployment history has exactly **15 complete source-checksum-matched versions**. All fourteen original full history rows and all application rows/old values are preserved. Configured catalog matches rehearsed schema. CLI status current, supported drift empty, explicit authorized repeat deployment no-op, read-only adapter and schema admission pass. No db push, reset, seed, target restore, authenticated customer action or notification send occurred.

Final native counts: **56 application tables / 314 validated constraints / 91 enabled user + 624 enabled internal triggers / 184 valid-ready-live indexes / 67 functions**. The original one application row remains; User/Workspace remain empty and no privacy request/session/customer/workspace fixture was introduced. Flags and original service/configuration/volume/networking/credentials remain unchanged.

After the regression failure below, a read-only stop verification again proved the entire configured data/history/catalog/raw-trigger state identical to the verified post-deploy snapshot and reverified the backup. It ran **no deployment retry**. These are last verified observations, not authorization to start consumers or another milestone.

## Actual unrestricted regression and blocked validation

Exact unrestricted command **npm run test:all** ran against operation-owned databases, never configured fixtures. It completed **340 passed / 1 failed**, with **490 expected later cases unexecuted**. Executed suites reported no skipped cases; this is **not** a zero-skip completed 831-case run or a clean regression pass.

| Executed summary                                  | Actual result                         |
| ------------------------------------------------- | ------------------------------------- |
| All unit suites, including new projection adapter | **303 passed**                        |
| PostgreSQL connection                             | **1 passed**                          |
| Customer authentication                           | **19 passed**                         |
| Management authentication                         | **17 passed / 1 failed**              |
| Remaining suites                                  | **Not executed** after runner stopped |

Failure: test/management-auth.e2e.test.js — **limits invitation management to SUPER_ADMIN for every other platform role**, existing **15,000 ms** deadline exceeded. Reported case duration **149,814 ms**; suite **173.03 s**. No assertion, timeout, clock, permission, migration or SQL guard was changed, and the failed invocation was not retried.

Read-only macOS power evidence reports **2026-11-08 10:20:01 −0800 Sleep**, then **10:22:30 −0800 DarkWake**, overlapping the suite that started **10:19:51**; Sleep appears again at **10:23:15**. This establishes a host sleep interruption during validation despite approved process-scoped idle-sleep prevention. It does not establish the sleep initiator, exact VM-clock behavior or every millisecond of causality, and is not evidence that migration fifteen caused an application defect. No persistent power setting/system or database clock was changed. A stable awake validation environment and a separately authorized continuation are needed before claiming full regression recovery.

| Validation                                                                                   | Actual current-operation result                                                                                                   |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Focused comparator unit / PostgreSQL                                                         | **33/33 + 4/4 PASS** before source safety preflight                                                                               |
| Standalone application build + Prisma generation                                             | PASS before tooling probes; unrestricted command build/generate also completed                                                    |
| Disposable actual restore / upgrade / fresh reference                                        | PASS                                                                                                                              |
| Native probes / worker-contract and schema admission                                         | PASS, as above                                                                                                                    |
| Configured migration/status/drift/no-op/readonly adapter                                     | PASS before regression; data/history/catalog/raw guards reverified read-only after failure                                        |
| Full unrestricted automated suite                                                            | **FAILED/incomplete: 340 passed, 1 failed, 490 unexecuted**                                                                       |
| Standalone Prisma format/validate/generate/typecheck commands                                | **Not run after mandatory stop**; do not substitute historical results                                                            |
| Final ESLint/repository format/OpenAPI generation-validation/registration/Socket.IO commands | **Not run after mandatory stop**                                                                                                  |
| Fresh dependency audits                                                                      | **Not run**; accepted nine moderate tooling / zero production findings remain historical only                                     |
| Public artifact hash check                                                                   | **26/26 byte-unchanged**; expected **159 business + 2 liveness** remains accepted inventory, not a new live Express inventory run |
| New documentation formatting / Git whitespace                                                | Executed for this report; no broader validation pass claimed                                                                      |

## Resource and evidence custody

The original recovery service, external volume, networking/authentication, prior archives, stopped operation, migration files and application security settings are preserved. The fresh verified archive, projection manifest, raw before/after catalog/history/data evidence, command statuses, authoring failures and failed unrestricted log remain private with checked custody.

After label/mount ownership checks, **only this operation's new disposable container was stopped**. Its volume, helper databases, actual restored-upgrade/reference data and logs remain retained for review. No container/volume or old recovery artifact was removed; no Docker-wide cleanup. Original recovery service remains running as independently verified before that isolated stop. No new source/database repair or second deployment attempt was made after the failure.

## Final applied checksum inventory

| Migration                                         | Applied SHA-256                                                    | State                    |
| ------------------------------------------------- | ------------------------------------------------------------------ | ------------------------ |
| 20261024000100_initial_domain                     | `eb9e3f098320fe755bddfe7e9b3534d51ff1d921471362b65a1dd419b31eedab` | Complete; source matched |
| 20261024000200_customer_auth_security             | `cc15025b5d7e93f248918bec3184d2bbdea5a2bf44db8945d9de3b9faa985b27` | Complete; source matched |
| 20261024000300_management_auth_mfa                | `d99b2148330bd83b55b53fc411490ce276cf294bcfce16a31cd98f17ef246412` | Complete; source matched |
| 20261024000400_workspace_lifecycle                | `77136af04d278d356048da16e28972cff56f4c52e7f78327253d4b68d325c5e9` | Complete; source matched |
| 20261025000100_task_completion                    | `d201b14ee2ce0f685fb3d579fe83d31451102d41719585c7e56c8d7a761f395a` | Complete; source matched |
| 20261025000200_assistance_processing              | `9d1d987832b8a355b00f69d14a34807319fa39cb048aeeb15d3d535686410fb7` | Complete; source matched |
| 20261025000300_notification_delivery              | `87dd60b0662683934759a0c5313706feedae03a6a3caa83cb479e6ae76703efc` | Complete; source matched |
| 20261025000400_workspace_chat                     | `b1d4d0048ec60ac56baad97182644928e80c863d510f526564295c950e9ac6e7` | Complete; source matched |
| 20261025000500_private_direct_messages            | `d05906c621870029f5ec8a36e3cc94f2ed7138b075befef0dd02e142c880e3e6` | Complete; source matched |
| 20261025000600_secure_files                       | `d69511505ec8a3765c879336e6487c7fb10df1d2e8ed79db80a05bd1d1ee0b7d` | Complete; source matched |
| 20261025000700_discussions_moderation             | `3a349a01aad7bc6092a4e2fa22bc682cf0d97c4805fae00750b6f057849a561e` | Complete; source matched |
| 20261026000100_comment_timestamp_default          | `c0c5b9648de3412abab81c84cb8da53c6a67d9e330e845bcb858017a3a1fa5fc` | Complete; source matched |
| 20261101000100_privacy_review_intake              | `e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899` | Complete; source matched |
| 20261107000100_lifecycle_compatibility_foundation | `b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b` | Complete; source matched |
| 20261108000100_ownership_transfer_decline         | `f656e3794c8452a83a39fd38a7bdd4d6e578f810420cb4aa6b21e7ef2d8efe75` | Complete; source matched |

## Remaining gates and recommendation

The fingerprint-projection blocker is **RESOLVED**, and configured migration fifteen is **APPLIED/SCHEMA-DATA VERIFIED**. **Post-deployment regression/release acceptance remains BLOCKED**. Do not redeploy migration fifteen or repair/reset the configured database to address a sleeping test runner. No rollback need is established by these data/catalog checks. Review the failed management-auth invocation and complete the unrestricted suite and unexecuted tooling/audits under separate continuation authorization before any readiness claim.

Production migration/rollback/recovery, least-privilege runtime/worker/migration roles, secrets/KMS, legal/privacy/notice/retention/hold/minimization, backup/WAL/provider-copy disposition, provider delivery, monitoring/proxy/capacity/consumer and historical clock/timing gates remain OPEN. R-01 optional transfer-or-retain remains approved; R-02–R-04 and other unapproved lifecycle decisions remain unresolved. No deactivation/reactivation/closure/dissolution/retirement, proof/grant/receipt execution, generation advancement, additional session revocation, automatic transfer, frontend, provider activation, rebranding or production deployment occurred.

## Exact reviewable changed files

- `scripts/database/fingerprint-projection.mjs`
- `scripts/database/run-all-tests.mjs`
- `scripts/database/run-domain-tests.mjs`
- `test/fingerprint-projection.test.js`
- `test/fingerprint-projection.e2e.test.js`
- `docs/database/local-migration-15-continuation.md`
- `docs/governance/BACKEND-EXIT-GATES.md`

Private/ignored orchestration, snapshot and compatibility/probe helpers are operation evidence, not new application behavior. Original stopped reports are unchanged.
