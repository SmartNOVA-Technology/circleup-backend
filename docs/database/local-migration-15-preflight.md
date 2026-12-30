# Controlled local migration fifteen — stopped preflight

2026-11-08. **MIGRATION FIFTEEN NOT DEPLOYED.** This is the first stopped execution record for the authorized controlled-local operation, not a successful deployment or a new implementation milestone. [Approved implementation](../workspaces/cu-be-ownership-decline-001-completion.md), [migration contract](../workspaces/ownership-decline.md), [accepted migration fourteen](local-migration-14-completion.md), [exit gates](../governance/BACKEND-EXIT-GATES.md).

## Outcome and mandatory stop

The read-only preflight stopped at its application-data comparison. **The comparison setup used inconsistent fingerprint column projections. No changed application rows or unexpected catalog/history changes were observed.** No automatic comparison correction, repair, repeat preflight, backup, disposable restore, rehearsal or configured deployment was performed after that failure.

The owner authorization explicitly requires: “If any mandatory gate fails, stop without automatic repair, further deployment or starting another milestone.” This operation follows that boundary; successful offline diagnosis does not retrospectively mark the failed gate passed. Migration fifteen remains the only pending source version; the configured database was observed with **fourteen** complete source-checksum-matched versions. No later live verification after the stop is claimed.

## Fresh read-only evidence actually obtained

| Check                                                  | Actual result                                                                                                                                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accepted repository baseline                           | Last development implementation evidence is complete at **794/794**, zero failed/skipped; captured accepted source/evidence hashes match before this report/gate update                                 |
| Migration source                                       | Exactly fifteen files; all original fourteen hashes unchanged; fifteen SHA-256 **f656e3794c8452a83a39fd38a7bdd4d6e578f810420cb4aa6b21e7ef2d8efe75** matches explicit authorization                      |
| Environment/target                                     | **NODE_ENV development**, configured localhost:5432, database/role **circleup**; local TCP client independently identified original cluster                                                             |
| PostgreSQL                                             | **17.7 (Debian 17.7-3.pgdg12+1)**, not in recovery, cluster **7700377417857826854**                                                                                                                     |
| Docker provenance                                      | Accepted desktop-linux context/daemon ID; exact original recovery container ID/Image/Config/HostConfig/Mounts; accepted original volume labels/driver/creation/mountpoint; sole volume consumer matches |
| Image                                                  | Exact accepted **postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd** and image ID                                                                                        |
| Volume/network                                         | Original external **circleup-backend_postgres_data**; Docker configured/actual publication and host TCP listener restricted to **127.0.0.1:5432**                                                       |
| Clients/processes                                      | **0** other PostgreSQL client backends at inspection; **0** matching repository backend host application/worker/supervisor processes. Broader worker/container rollout gate was not completed           |
| History                                                | Exactly **14** complete, non-rolled-back, checksum-matched records; captured full history exactly equals accepted fourteen-migration evidence                                                           |
| Data                                                   | **56 application tables**, one total application row; all table row counts and stored row fingerprints agree with accepted evidence. User and Workspace both have **0 rows**                            |
| SQL catalog                                            | Captured complete logical catalog exactly matches accepted fourteen-migration evidence; same existing pre-established snapshot coverage/exclusions                                                      |
| SQL protections, checked offline from captured catalog | **314 validated constraints; 90 enabled user + 624 enabled internal triggers; 184 valid/ready/live indexes; 67 functions**                                                                              |
| Activation                                             | Compatibility reads, privacy intake, file storage/scanning, notification email/bootstrap remain disabled; delivery gateways unconfigured; no configuration change                                       |

The original service/volume/networking/authentication were inspected, not restarted/recreated/repaired. Logical rows, not running-cluster physical bytes or transient statistics, are the preservation scope of the established snapshot design. No credentials, private artifact paths or row contents are published.

## Exact blocker and offline diagnosis

The preflight compared whole table fingerprint payloads, including their `columns` descriptors. The accepted migration-fourteen closure used its earlier **pre-fourteen original-column projection** when fingerprinting original rows; its catalog separately includes the three columns added in fourteen. The new preflight fingerprinted the complete current fourteen-column schema and incorrectly required those payload descriptors to be byte-identical.

| Table     | Columns present only in the current fingerprint descriptor | Accepted/current rows | Stored row fingerprint |
| --------- | ---------------------------------------------------------- | --------------------- | ---------------------- |
| User      | lifecycleVersion, authorizationGeneration                  | **0 / 0**             | Equal                  |
| Workspace | authorizationGeneration                                    | **0 / 0**             | Equal                  |

No columns are missing from the current projection. These are the already approved migration-fourteen fields, not proposed changes from migration fifteen. The other 54 table payloads match exactly. All **56 counts/fingerprints**, original full history and identity match; full catalog equality includes the current field definitions, zero CHECKs, privileges, functions, enums, triggers and indexes. Both affected tables being empty means the captured row-fingerprint equality is not concealing differing values in those columns.

**This was an avoidable preflight-harness error, not demonstrated database drift or data alteration.** The initial failed check is retained, and it has not been silently relabelled as a passed preflight. Diagnosis used only already captured private snapshots; it opened no new connection to the configured target. No comparator code, normalization, CHECK-rendering exception or database guard was changed.

A proposed continuation should compare using the same explicit per-table column projection as the accepted fingerprint evidence, while separately requiring the complete current catalog/field definitions and original rows to match. It must not ignore fields, truncate comparisons, introduce generic normalization or add a seventh CHECK exception. Before any resumed deployment, review that correction and rerun fresh target/client/source/history/catalog/data checks and every remaining backup/rehearsal gate; the stopped snapshots are not substitute authorization or fresh evidence.

## Backup, rehearsal and deployment status

| Stage                                                                             | Actual status                                                     |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Fresh private custom backup/header/listing/SHA-256                                | **NOT EXECUTED** — stopped before backup                          |
| Actual disposable restoration/owners/ACL comparison                               | **NOT EXECUTED**                                                  |
| Six exact CHECK-rendering comparison rules                                        | Existing rules unchanged; **not exercised against a new restore** |
| Restored-upgrade and independent fresh reference                                  | **NOT EXECUTED**                                                  |
| Native invalid-write/expiry/terminal-deletion probes                              | **NOT EXECUTED**                                                  |
| Rehearsal status/drift/redeploy/adapter                                           | **NOT EXECUTED**                                                  |
| Immediate configured deployment recheck / Prisma Migrate Deploy                   | **NOT EXECUTED**                                                  |
| Configured post-fifteen data/history/catalog/status/drift/no-op/adapter/admission | **NOT EXECUTED**; no fifteen-migration target state claimed       |

No owned container, volume or rehearsal database was created by this operation, so none was removed. Existing backups, recovery archives and stopped-operation resources were preserved. New evidence custody is verified as current-user ownership, directory **0700**, files **0600**, outside Git. This directory contains inspection/failure evidence, **not a fresh PostgreSQL backup or recovery point**.

## Application/worker compatibility — static findings only

Accepted source hashes and current static inspection confirm that the new action checks the DECLINED enum plus enabled history/delete guards and fails closed with 503 when unavailable. The new notification source explicitly allows OWNERSHIP_TRANSFER_DECLINED. The existing worker rejects unknown event kinds with UNSUPPORTED_EVENT; an older worker must not consume that new contract.

The required later rollout remains **schema first with applications/workers stopped**, verify migration/source-compatible admission and updated closed allowlists, then separately approve any process restart; external delivery/intake/lifecycle flags stay disabled. No application or worker was started here. These static findings do **not** complete the live/rehearsal compatibility gate, which remains unexecuted after the mandatory stop.

## Tests, tooling and security reporting

**No new automated suite was invoked: zero test cases executed by this operation.** That is unexecuted work, not a zero-skip regression pass. The accepted **794/794** is historical code/disposable-testing evidence only.

Prisma format/validate/generate, build/typecheck, ESLint, OpenAPI generation/validation/registration, Socket.IO validation, migration CLI status/drift/redeploy and full/production dependency audits were **not run** after the preflight stop. The last accepted **159 business + 2 liveness** registrations and **9 moderate development-tooling / 0 production** audit findings remain historical evidence, not new results. Only the new documentation formatting and Git whitespace checks were executed for this stopped report. No source, migration, dependency/lockfile, assertion or deadline was changed.

## Observed history and source checksum inventory

This is the **read-only SQL/history-to-source comparison**, not a successful Prisma CLI deploy/status result.

| Migration                                         | SHA-256                                                            | Observed state                           |
| ------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------- |
| 20261024000100_initial_domain                     | `eb9e3f098320fe755bddfe7e9b3534d51ff1d921471362b65a1dd419b31eedab` | Applied; source matched                  |
| 20261024000200_customer_auth_security             | `cc15025b5d7e93f248918bec3184d2bbdea5a2bf44db8945d9de3b9faa985b27` | Applied; source matched                  |
| 20261024000300_management_auth_mfa                | `d99b2148330bd83b55b53fc411490ce276cf294bcfce16a31cd98f17ef246412` | Applied; source matched                  |
| 20261024000400_workspace_lifecycle                | `77136af04d278d356048da16e28972cff56f4c52e7f78327253d4b68d325c5e9` | Applied; source matched                  |
| 20261025000100_task_completion                    | `d201b14ee2ce0f685fb3d579fe83d31451102d41719585c7e56c8d7a761f395a` | Applied; source matched                  |
| 20261025000200_assistance_processing              | `9d1d987832b8a355b00f69d14a34807319fa39cb048aeeb15d3d535686410fb7` | Applied; source matched                  |
| 20261025000300_notification_delivery              | `87dd60b0662683934759a0c5313706feedae03a6a3caa83cb479e6ae76703efc` | Applied; source matched                  |
| 20261025000400_workspace_chat                     | `b1d4d0048ec60ac56baad97182644928e80c863d510f526564295c950e9ac6e7` | Applied; source matched                  |
| 20261025000500_private_direct_messages            | `d05906c621870029f5ec8a36e3cc94f2ed7138b075befef0dd02e142c880e3e6` | Applied; source matched                  |
| 20261025000600_secure_files                       | `d69511505ec8a3765c879336e6487c7fb10df1d2e8ed79db80a05bd1d1ee0b7d` | Applied; source matched                  |
| 20261025000700_discussions_moderation             | `3a349a01aad7bc6092a4e2fa22bc682cf0d97c4805fae00750b6f057849a561e` | Applied; source matched                  |
| 20261026000100_comment_timestamp_default          | `c0c5b9648de3412abab81c84cb8da53c6a67d9e330e845bcb858017a3a1fa5fc` | Applied; source matched                  |
| 20261101000100_privacy_review_intake              | `e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899` | Applied; source matched                  |
| 20261107000100_lifecycle_compatibility_foundation | `b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b` | Applied; source matched                  |
| 20261108000100_ownership_transfer_decline         | `f656e3794c8452a83a39fd38a7bdd4d6e578f810420cb4aa6b21e7ef2d8efe75` | Pending; explicitly approved SQL matched |

## Remaining gates and review boundary

The immediate blocker is the fingerprint-projection comparison setup. **No repair of the original database is indicated by these captured results.** A separately reviewed continuation must establish a correct same-projection preservation check and repeat the complete safety procedure before any configured write. No automatic migration/deployment retry follows this report.

All production migration/rollback/recovery, least-privilege runtime/worker/migration roles, secrets/KMS, legal/privacy/notice/retention/hold/minimization, provider/backup/WAL-copy disposition, monitoring/proxy/capacity/consumer and historical clock/timing gates remain open. R-01 optional transfer-or-retain approval is unchanged; R-02–R-04 and unapproved lifecycle decisions remain open. No lifecycle execution, generation/session effect, automatic transfer, frontend, provider activation, rebranding or new milestone began.

## Public change inventory

- `docs/database/local-migration-15-preflight.md` — this stopped-preflight and offline diagnosis record.
- `docs/governance/BACKEND-EXIT-GATES.md` — new current stop/gates; previous acceptance, implementation and failed-operation history preserved.

The inspection harness, raw snapshots, checksum inventory and failed command/status evidence are private/ignored operational artifacts, not application changes.
