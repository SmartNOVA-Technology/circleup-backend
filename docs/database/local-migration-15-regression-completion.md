# Migration fifteen — post-deployment regression completion

2026-11-08. **CU-DB-M15-REGRESSION-CONTINUATION: COMPLETE FOR LOCAL DEVELOPMENT REVIEW.** The exact unrestricted suite passed **831/831**, zero failures/skips; all requested tooling and final read-only preservation checks passed. **No migration was reapplied and no configured database writes were performed.** Production, providers, consumer restart and account/workspace lifecycle activation are not approved.

[Deployment-success/regression-failure evidence](local-migration-15-continuation.md), [earlier stopped projection preflight](local-migration-15-preflight.md), [accepted migration fourteen](local-migration-14-completion.md), [decline implementation](../workspaces/cu-be-ownership-decline-001-completion.md), [exit gates](../governance/BACKEND-EXIT-GATES.md). Previous reports and private failures remain unchanged; this report supplies new results rather than rewriting them.

## Read-only original-target identification and preservation

Initial, final and after-cleanup checks independently verified:

- NODE_ENV **development**; configured localhost:5432 database/role **circleup**; host listener and Docker publication **127.0.0.1:5432** only.
- PostgreSQL **17.7 (Debian 17.7-3.pgdg12+1)**, not in recovery, original cluster **7700377417857826854**.
- Exact accepted desktop-linux context/daemon ID, pinned PostgreSQL image ID/digest, original recovery container/configuration/mounts and original external **circleup-backend_postgres_data**, unchanged provenance and sole consumer. Original container startup time/restart count remained unchanged.
- Zero other original-cluster client backends, no matching backend host application/worker/supervisor or unexpected running Docker service at the checks. No configured application/worker was started.
- **15 complete source-checksum-matched migration records**, including exact preservation of the original fourteen full records. Approved fifteenth checksum remains **f656e3794c8452a83a39fd38a7bdd4d6e578f810420cb4aa6b21e7ef2d8efe75**.
- Full post-fifteen catalog, every application-table fingerprint and complete history match accepted deployment/stop evidence, then match this operation's initial snapshot exactly. **56 application tables / one application row**, User/Workspace remain empty. No AuthRateLimit or other application row was created/changed by configured verification.
- **314 validated constraints; 91 enabled user + 624 enabled internal triggers; 184 valid/ready/live indexes; 67 functions**. All raw trigger names/definitions and complete logical metadata agree with accepted evidence. TransferStatus is exactly PENDING/ACCEPTED/CANCELLED/EXPIRED/DECLINED; reviewed history-function body and enabled ownership_declined_delete_guard are present.
- Source configuration bytes and validated disabled compatibility, privacy-intake, storage/scanning, notification-email/bootstrap and delivery-gateway settings remain unchanged. No lifecycle/generation/session effect or provider activation.

Configured SQL uses explicit read-only transactions; host/adapter/CLI verification additionally uses per-connection default_transaction_read_only, not a persistent setting change. Prisma Migrate Status, supported schema diff and read-only DatabaseService/schema admission passed initially and finally. There was **no configured Prisma Migrate Deploy**, reset, seed, restore, repair, authenticated customer action or HTTP smoke test. Versioned migrations run only as normal setup inside the new disposable test environment.

The established logical snapshot scope is retained; physical running-volume bytes/transient statistics are not claimed immutable. No new normalization, catalog omission, CHECK exception, SQL guard or source security setting was introduced.

## Previous interruption — facts and limits

The previous authorized run recorded **340 passed / 1 failed / 490 unexecuted**. Its management-auth test **limits invitation management to SUPER_ADMIN for every other platform role** exceeded its unchanged **15,000 ms** deadline; reported case duration **149,814 ms**, suite **173.03 s**. Saved command status is **exit 1, signal null, error null**, not an externally signalled/killed runner.

Its captured power log records **2026-11-08 10:20:01 −0800 Sleep → 10:22:30 DarkWake**, during the suite starting **10:19:51**. A later Sleep appears at **10:23:15**. The retained old PostgreSQL container remains stopped with its recorded ID, volume, startup time and **zero automatic restarts**; it was deliberately stopped after failure and was not restarted or reused here.

This proves a host sleep transition overlapped the old invocation. It does not identify the sleep initiator or conclusively separate runner suspension, Docker VM scheduling, network latency and clock behavior across that interval. No continuous authenticated time series existed for that failed interval, so uninterrupted PostgreSQL availability during sleep is **not** inferred from restart metadata. The later passing run supports interrupted execution as a hypothesis; it does not by itself prove the historical cause or justify changing management-auth permissions/deadlines. Management-auth source, fixtures, role restrictions and all test policies retain their accepted hashes.

## Stable new validation environment

Only a **new independently owned PostgreSQL 17.7 container/volume** was used. Labels, pinned image, sole new-volume mount, no original-volume mount, random loopback-only port, distinct system identifier, permanent PID-1 process/readiness and two stable independent authenticated identities passed the previously verified readiness observer. The old stopped deployment/rehearsal resources were retained as evidence.

Before the unrestricted run: AC power connected, laptop lid open and responsive command execution; about **163.08 GiB** host free disk, **390.79 GiB** reported VM filesystem availability, and **33%** system-wide free memory at sampling. These are observed resource readings, not a new production capacity policy or a guarantee against overcommit.

The installed macOS caffeinate manual was inspected. Approved transient **-dims** utility-scoped assertions were used: PreventUserIdleSystemSleep, PreventUserIdleDisplaySleep, **AC-only PreventSystemSleep**, and PreventDiskIdle. Assertion ownership was verified against the actual validation utility PID in pmset output. This adds AC system/display/disk assertions to the earlier idle-only mechanism; it changes no persistent power preference, clock, Docker or database setting. Assertions release with their utility process. They do not guarantee protection against forced sleep, lid closure, battery shutdown or every power transition.

Warm-up: **10** bounded read-only clock/identity samples, zero query errors, maximum round trip **7.14 ms**, database-minus-host-midpoint estimates **−0.77 to +0.67 ms**, no observed Sleep/DarkWake. The original volume and historical evidence resources were never mounted/reused for fixtures.

## Exact unrestricted result and continuous observations

**npm run test:all — 831/831 passed, zero failures, zero skips.** All **19** summary groups completed: **303 unit + 528 PostgreSQL cases**. Inventory reconciles exactly to the accepted **794 baseline + 37 projection cases**. No selection, exclusions, altered fixtures, increased deadlines or weakened assertions/SQL controls were used. The management suite passed **18/18**, including the previously timed-out test.

This validation authorization invoked the exact unrestricted command **once**; no automatic full-suite retry occurred. Status **0**, signal **null**, error **null**, command-bound timeout **false**. Complete output contains no unhandled-error markers; all runners completed.

- Recorded command wall duration: **252.31 seconds**.
- **253** continuous read-only owned-database clock/identity observations, **0** monitoring errors; same cluster/postmaster identity throughout.
- Maximum round trip **16.28 ms**; database-minus-host-midpoint estimates **-0.67 to +7.39 ms**. These are latency-bracketed estimates with host timestamp resolution uncertainty, not proof of an absolute UTC offset or clock adjustment.
- Maximum absolute host wall-minus-monotonic **inter-sample interval** discrepancy **0.98 ms**. Overall wall/monotonic aggregate spans include different diagnostic endpoints and are not used as a drift claim.
- Periodic power checks retained AC/lid state; zero errors. The complete power log has **no Sleep/DarkWake** in the regression window, including second-resolution boundary alignment. No such events occurred during tooling either.

No large current discontinuity was observed. Historical sleep/skew initiators and exact old timing causality remain uncertain; this run validates the measured awake environment, not immunity from future forced sleep or universal test repeatability.

## Tooling, schema and API contracts

| Executed command / check                    | Actual result                                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| npm run prisma:format                       | PASS; schema source hash unchanged                                                                                       |
| npm run prisma:validate                     | PASS; pinned **Prisma 7.10.1**                                                                                           |
| npm run prisma:generate                     | PASS                                                                                                                     |
| npm run typecheck                           | PASS                                                                                                                     |
| npm run build                               | PASS                                                                                                                     |
| npm run lint                                | PASS                                                                                                                     |
| npm run format:check                        | PASS; repeated for final documentation                                                                                   |
| npm run openapi:generate                    | PASS                                                                                                                     |
| npm run openapi:validate                    | PASS                                                                                                                     |
| Actual REST registration / contract tests   | PASS; initialized Express/Nest reconciliation: **159 business + 2 liveness = 161**                                       |
| npm run socket:validate                     | PASS                                                                                                                     |
| git diff --check                            | PASS, including final documentation tree                                                                                 |
| Prisma Migrate Status / supported diff      | PASS initially/finally/after cleanup; fifteen current, no supported drift; **no deployment/no-op redeploy invoked here** |
| Read-only Prisma adapter / schema admission | PASS, no source fixture or service listener                                                                              |
| Model/field/migration inventory             | **56 models / 517 scalar-enum fields / fifteen unchanged versioned SQL files**                                           |
| Public artifact hashes                      | **26/26 byte-unchanged**, including approved decline and all unrelated REST/Socket contracts                             |
| Final original preservation                 | PASS; full data/history/catalog/raw guards identical to initial and accepted post-fifteen state                          |

No application/test/migration/configuration/dependency/lockfile change was necessary. Generated client/build outputs were regenerated normally; all protected public/source artifacts retain their accepted hashes. The only public edits are this report and the appended current exit-gate outcome.

## Fresh dependency audits

Normal **npm audit --json** completed with expected **exit 1**, no signal/incomplete result, **9 moderate / 0 high / 0 critical** findings. Production-only **npm audit --omit=dev --json** completed **exit 0, zero findings**. Low/info are zero. This is current audit evidence, not a production security certification.

Affected development-tooling entries: **@eslint/config-array, @typescript-eslint/eslint-plugin, @typescript-eslint/parser, @typescript-eslint/type-utils, @typescript-eslint/typescript-estree, @typescript-eslint/utils, eslint, minimatch, typescript-eslint**. The root reported issue is minimatch glob amplification denial-of-service; the nine entries include dependency-chain propagation, not nine independent application defects. Developer/CI handling of hostile file/glob inputs remains a tooling risk.

The audit proposes generic fixes on some paths and older eslint **9.39.5** / typescript-eslint **8.36.0** versions, flagged as semver-major changes by the audit. They were **not** force-applied, downgraded or overridden; compatibility-safe resolution requires a separate reviewed dependency task. Package and lockfile hashes are unchanged. Historical ten-/nine-entry and failed/incomplete audit evidence remains retained.

## Final custody and preserved evidence

The original recovery service/external volume/networking/authentication/credentials are unchanged; it was not restarted. The prior stopped-operation container remains stopped with the same ID, volume, startup and restart count, and was not reused or mutated. Historical reports, raw failed logs/diagnostics, the projection manifest and all earlier recovery artifacts remain retained.

Deployment backup remains **335,140 bytes**, SHA-256 **43e85103d04afa38272a9e392aa4cbe0a3f2976c80edf23d106c51af1d9cc820**, current-user directory **0700** / file **0600**, reverified unchanged. No new original-database backup/restore or migration was needed for this validation-only operation. Private locations, credentials, connection strings and row contents are withheld.

After success, ownership labels/sole mount were rechecked and **only this new operation's container and volume were stopped/removed**. Original state was verified read-only again afterward. New complete command statuses, logs, clock/power/resource diagnostics and hashes are retained privately outside Git with verified custody. No Docker-wide cleanup occurred. Transient sleep assertions ended with their utility processes.

One preparatory orchestration import failed before target connection/resource creation/test execution: realpathSync was initially imported from node:path instead of node:fs. Only the ignored helper import was corrected; that zero-test invocation is preserved separately. It was not a safety-gate failure, full-suite retry, application repair or configured-database action. All actual configured safety and regression/tooling gates passed.

## Local acceptance and remaining boundaries

**Migration-fifteen post-deployment regression/tooling blocker: RESOLVED for local development review.** The earlier migration remained valid; this operation supplied the missing complete validation without redeployment. No migration or configured data repair is indicated or performed.

Production rollout/migration/rollback/recovery and least-privilege runtime/worker/migration roles, secrets/KMS, legal/privacy/purpose/notice/retention/hold/minimization, backup/WAL/provider-copy disposition, provider delivery, monitoring/proxy/capacity/consumer approval and historical timing uncertainty remain OPEN. Worker/application restart or delivery activation is not authorized by this completion. Keep updated closed event allowlists in any separately approved consumer rollout; do not start old workers against the new contract.

R-01 optional transfer-or-retain approval is unchanged. R-02–R-04 and other unapproved lifecycle/security/legal decisions stay unresolved. No new migration/ownership feature, deactivation/reactivation/closure/dissolution/PERSONAL retirement, proof/grant/receipt, generation advancement, revocation, automatic transfer, frontend, provider, rebranding or production milestone began. **Stop after this validation continuation.**

## Final unchanged applied checksum inventory

| Migration                                         | SHA-256                                                            | Read-only observed state |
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

## Public change inventory

- `docs/database/local-migration-15-regression-completion.md` — this dedicated completion/environment/security/preservation report.
- `docs/governance/BACKEND-EXIT-GATES.md` — new current resolved regression outcome; historical deployment-success/regression-failure entries unchanged below it.
