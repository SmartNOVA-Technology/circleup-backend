# Controlled local migration fourteen — stopped preflight

2026-11-07, America/Los_Angeles. Migration `20261107000100_lifecycle_compatibility_foundation`. The owner explicitly authorized fresh local inspection, private backup, actual restoration, independent rehearsal and conditional deployment, with the requirement: **“If any mandatory gate fails, stop without automatic repair or deployment.”** This operation stopped at disposable database creation. **Migration fourteen was not deployed. The configured database remains at thirteen complete migrations.**

Prior [migration-thirteen deployment](local-migration-13-resumed.md), [Phase B recovery](recovery-phase-b-validation.md), [foundation implementation and 623-test evidence](../privacy/cu-be-014a201-completion.md), [v1.0 contract](../privacy/CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) and all historical stopped reports remain unchanged. See the [current exit gates](../governance/BACKEND-EXIT-GATES.md).

## Fresh identification and read-only preservation

| Gate               | Actual result                                                                                                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment        | NODE_ENV **development**; configured database/role **circleup**, local localhost:5432 credentials successfully authenticated in a short-lived read-only host TCP transaction                                                                              |
| Cluster            | **7700377417857826854**, matched through host TCP and container-local socket snapshots; not in recovery                                                                                                                                                   |
| Version/image      | **PostgreSQL 17.7 (Debian 17.7-3.pgdg12+1)**; exact approved image `postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd` and recorded image ID                                                                               |
| Docker provenance  | Original **desktop-linux** local Unix-socket context and accepted daemon identity matched                                                                                                                                                                 |
| Original service   | Same accepted container ID, image, Config, HostConfig and mounts as recorded after migration thirteen; direct non-initializing PostgreSQL entrypoint, read-only root and existing runtime settings preserved                                              |
| Volume/network     | Original external **circleup-backend_postgres_data**, unchanged creation/label/mountpoint provenance; only accepted recovery service consumes it; exact publication **127.0.0.1:5432**, no wider exposure                                                 |
| Repository Compose | Source configuration checksum unchanged; it was reviewed but not started. The separately accepted standalone recovery service remains authoritative; no Compose recreation/replacement occurred                                                           |
| Clients            | No competing database client, matching host application/worker process or unexpected running Docker service at target identification and stopped-operation verification                                                                                   |
| Applied history    | **13/13 complete, unrolled-back, checksum-matched records**; full history equals accepted migration-thirteen evidence                                                                                                                                     |
| Pending SQL        | Exactly fourteen versioned files; only approved migration fourteen is pending. All thirteen historical SQL hashes match accepted evidence                                                                                                                 |
| Current data       | All **56** application-table original-column fingerprints equal accepted evidence: one AuthRateLimit row, all other application tables empty; no customer or privacy request created                                                                      |
| Catalog            | Entire captured logical catalog matches accepted migration-thirteen evidence, including native enums/types/collations, columns/defaults, functions, constraints, user/internal triggers, indexes, comments, ownership, role attributes, ACLs and settings |
| Integrity counts   | **312 validated constraints**, **90 enabled user triggers**, **624 enabled internal FK triggers**, **184 valid/ready/live indexes**, **67 public functions**                                                                                              |
| Activation         | Resolved compatibility reads **false**; privacy-review intake, storage/scanning/email/bootstrap providers disabled and credential gateways unconfigured. No environment flag or configuration was changed                                                 |

Read-only catalog/data snapshots use explicit repeatable-read read-only transactions. The fresh stopped-operation verification again matched the complete initial source snapshot, including identity, every migration-history row and all data/catalog fingerprints. No source change was observed during backup or disposable initialization.

The approved SQL SHA-256 matches:

`b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b`

It contains only the transaction-wrapped three NOT NULL DEFAULT 0 columns and two zero-only CHECKs. No other schema change, backfill or historical update is authorized or performed. The current repository still has 56 Prisma models and fourteen migration files; the configured schema still has thirteen applied migrations and none of the three foundation columns.

## Fresh private backup

**Backup creation and archive verification passed.** A fresh PostgreSQL custom-format dump of the configured database was streamed outside Git; private paths and credentials are withheld.

- **334,591 bytes**, PGDMP header verified.
- SHA-256: `b6dfbd633944c07890f8bb5ec99f1b82cc58f4a632bfa132d267c447a3801222`.
- Archive listing passed with **57 table-data entries**: 56 application tables plus migration history.
- Current-user ownership, directory **0700** and file **0600** permissions verified; archive checksum and custody reverified after the stop.
- Dump retained with private manifests/logs. Existing recovery archives, copies and earlier backups remain intact.

**This fresh archive was not restored.** Listing/hash/custody success does not replace actual restore verification. Older successful restorations are historical evidence only.

## Mandatory stop — disposable initialization readiness race

A separate operation-owned disposable instance used the same pinned PostgreSQL image, a new labelled volume and a random loopback port. Its mount inspection excluded the original volume. The initial readiness probe succeeded; the immediately following `createdb` failed because the Unix socket was absent. No disposable rehearsal database was created and `pg_restore` was never invoked.

Preserved timestamped Docker logs establish this sequence on the disposable instance:

| UTC time        | Observed event                                                |
| --------------- | ------------------------------------------------------------- |
| 16:53:43.947    | Temporary initialization PostgreSQL process reported ready    |
| 16:53:44.044    | Temporary process received its expected shutdown request      |
| 16:53:44.053    | Temporary initialization server reported shutdown             |
| By 16:53:44.135 | `createdb` failed with missing Unix socket; stop was recorded |
| 16:53:44.146    | Image entrypoint reported initialization complete             |
| 16:53:44.166    | Permanent PID 1 PostgreSQL process reported ready             |

The orchestration accepted temporary initialization-server readiness before the final server was available. This is a disposable-startup readiness race, **not observed corruption or an identity discrepancy in the original cluster**. It was not repaired or retried. The original recovery service bypasses initialization and was not restarted/replaced.

Read-only evidence was collected, the original source was verified unchanged, and only the operation-owned disposable container was cleanly stopped after matching its ownership label and sole new-volume mount. Its stopped container and new volume are retained for review; no original resource or backup was removed.

A separate earlier orchestration construction error referred to a nonexistent migration-fourteen historical preflight file rather than the existing migration-thirteen preflight report. It occurred before any Docker or SQL command; its private stop record is retained. Only that input-path reference was corrected before the successful fresh inspection. No database safety rule or comparison exception was changed.

## Not executed and comparison boundaries

| Required later gate                                                  | Actual status                                                                                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actual restore and complete restored catalog/data/history comparison | **BLOCKED / not executed**: disposable database creation failed first                                                                                               |
| Five exact CHECK-rendering equivalents                               | Existing comparator unchanged; **no restored comparison occurred**, no equivalence result claimed and no new exception introduced                                   |
| Restored migration-fourteen rehearsal                                | **Not executed**                                                                                                                                                    |
| Independent fresh reference deployment                               | **Not executed**                                                                                                                                                    |
| Disposable zero-default/nonzero/NULL write probes                    | **Not executed**                                                                                                                                                    |
| Conditional configured migration deployment                          | **Not executed**; target remains at thirteen                                                                                                                        |
| Post-fourteen migration status/drift/no-op/adapter/schema admission  | **Not executed**; new backend was not started against schema thirteen                                                                                               |
| Unrestricted `npm run test:all`                                      | **Not run in this operation** after mandatory stop. Prior **623/623, zero failed/skipped** is accepted implementation evidence, not a fresh migration-operation run |
| Provider, lifecycle, generation or session effects                   | **None**; no fixture, db push, reset, target restore, grant change, lifecycle execution or provider activation                                                      |

No PostgreSQL integrity constraint, trigger, migration, application source, package/lockfile, original container configuration, HBA/credential or system clock was modified. The complete logical snapshot design retains its existing exclusions for physical OIDs and transient statistics; no new catalog omission or normalization was introduced.

## Resume boundary and remaining gates

**Controlled deployment is blocked on successful actual restoration and all subsequent rehearsal/deployment/regression prerequisites.** Do not resume by simply applying migration fourteen. A separately authorized continuation must first review the disposable startup sequence and require permanent-server readiness and a successful stable owned-instance connection before database creation, then repeat fresh target/client/history/data/catalog/backup verification. No readiness correction or automatic retry is implemented by this stopped operation.

Keep compatibility reads false. The new binary requires schema fourteen and must not start on the current schema thirteen. No A.2-02, proof, closure/deactivation/reactivation/dissolution, generation advancement, additional revocation, provider, frontend, rename or production work began.

Production migration/recovery, least-privilege runtime/worker/migration credentials, secrets/KMS, purpose/notice/retention/holds/minimization and C/Q/R decisions, backup/WAL/provider-copy disposition/suppression, monitoring/proxy/capacity and consumer E2E remain open. The prior nine moderate development-tooling findings and historical ten-entry evidence remain tracked; no dependency update or fresh audit is claimed here. Prior historical clock/retry uncertainty is not closed by this operation.

## Source and applied checksums

The following table distinguishes on-disk expected SQL from the freshly inspected applied history. The original thirteen full history rows remain identical after the stop.

| Migration                                         | SQL SHA-256                                                        | Configured status             |
| ------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------- |
| 20261024000100_initial_domain                     | `eb9e3f098320fe755bddfe7e9b3534d51ff1d921471362b65a1dd419b31eedab` | Applied, complete and matched |
| 20261024000200_customer_auth_security             | `cc15025b5d7e93f248918bec3184d2bbdea5a2bf44db8945d9de3b9faa985b27` | Applied, complete and matched |
| 20261024000300_management_auth_mfa                | `d99b2148330bd83b55b53fc411490ce276cf294bcfce16a31cd98f17ef246412` | Applied, complete and matched |
| 20261024000400_workspace_lifecycle                | `77136af04d278d356048da16e28972cff56f4c52e7f78327253d4b68d325c5e9` | Applied, complete and matched |
| 20261025000100_task_completion                    | `d201b14ee2ce0f685fb3d579fe83d31451102d41719585c7e56c8d7a761f395a` | Applied, complete and matched |
| 20261025000200_assistance_processing              | `9d1d987832b8a355b00f69d14a34807319fa39cb048aeeb15d3d535686410fb7` | Applied, complete and matched |
| 20261025000300_notification_delivery              | `87dd60b0662683934759a0c5313706feedae03a6a3caa83cb479e6ae76703efc` | Applied, complete and matched |
| 20261025000400_workspace_chat                     | `b1d4d0048ec60ac56baad97182644928e80c863d510f526564295c950e9ac6e7` | Applied, complete and matched |
| 20261025000500_private_direct_messages            | `d05906c621870029f5ec8a36e3cc94f2ed7138b075befef0dd02e142c880e3e6` | Applied, complete and matched |
| 20261025000600_secure_files                       | `d69511505ec8a3765c879336e6487c7fb10df1d2e8ed79db80a05bd1d1ee0b7d` | Applied, complete and matched |
| 20261025000700_discussions_moderation             | `3a349a01aad7bc6092a4e2fa22bc682cf0d97c4805fae00750b6f057849a561e` | Applied, complete and matched |
| 20261026000100_comment_timestamp_default          | `c0c5b9648de3412abab81c84cb8da53c6a67d9e330e845bcb858017a3a1fa5fc` | Applied, complete and matched |
| 20261101000100_privacy_review_intake              | `e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899` | Applied, complete and matched |
| 20261107000100_lifecycle_compatibility_foundation | `b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b` | **Pending; not applied**      |

## Documentation and stop verification checks

**PASS:** repository formatting, Git whitespace and **62** local links in the two updated documents. All **29** operation-protected configuration/schema/migration/historical-evidence checksums remain unchanged; **41** accepted foundation deliverable paths outside the intentionally updated exit-gate register also match their recorded final hashes. Only this new report and the exit-gate register are public deliverable changes; operation-local orchestration and private evidence are not tracked application changes.

“Unchanged” source evidence describes logical data/history/catalog and service configuration/provenance. It does not claim byte-for-byte immutability of a running PostgreSQL volume or transient statistics. The existing development role remains privileged; this stopped local operation establishes no production least-privilege or physical-integrity certification.
