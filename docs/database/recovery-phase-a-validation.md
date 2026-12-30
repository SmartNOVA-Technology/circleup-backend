# Phase A — Independent PostgreSQL recovery-copy validation

2026-11-01, America/Los_Angeles. **COPY-ONLY validation completed and independently reviewed. Original service remains stopped.** No original-volume writable mount, host port, migration thirteen, privacy intake, application/worker startup, repair, provider or unrelated feature was authorized or performed.

Authority: the owner's “Phase A: Independent PostgreSQL Recovery-Copy Validation” instruction. See [offline investigation and non-executed original-service plan](local-postgres-recovery-investigation.md), [preserved stopped migration-thirteen preflight](local-migration-13-preflight.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md). This report does not grant Phase B/original-volume startup authority.

## Independent review outcome

A separate review agent performed **independent automated technical review**, not human/legal sign-off. It independently streamed the physical archive, recomputed archive/manifest hashes, checked every one of the 1,574 files and 28 directories, verified safe paths, numeric ownership and 0700/0600 custody, and reviewed exact execution-script hashes before writable copy execution. It identified tooling defects before execution and required stricter mount/capability/state/catalog guards. Each subsequent instrumentation correction was independently reviewed before a controlled retry or copy-only resume.

Final outcome review: **PASS**. The reviewer independently verified fresh logical archive bytes/hash/header/listing, matching data/history/catalog, the existing five exact CHECK rules, final original source preservation and the stopped retained copy. Its approval is limited to the evidence and copy-only operation. It does not approve production, original-volume writes, listener exposure, a migration or privacy activation.

Private review records bind these final scripts:

| Tooling artifact        | SHA-256                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| Phase A control         | `430d919266e6d8d8ac15c0c7641e8910f1a6a4cd7a456c4f366413d9c9583047` |
| Read-only snapshot      | `2ff9eb8b274ff62469ab50c749db0596cd251b00cdaebba190af5feafb0fc990` |
| Legacy metadata queries | `2df852859618bcbc4a60762bc49d577be2f30ef3adc5d3356060dd4787316f5a` |

These operation tools and pointers are ignored local tooling; private archives, data/catalog snapshots and review evidence reside outside Git. No application/schema/migration/comparator source was edited.

## Original preservation and pre-boot copy fidelity

Read-only revalidation checked the local desktop-linux daemon/context, exact pinned image, retained volume labels/creation/mountpoint, absence of original-volume consumers, archive custody and all source file hashes. It was repeated before extraction, before startup, before the reviewed resume and at completion.

- Original cluster system identifier: **7700377417857826854**, PG_VERSION 17, clean shut down. Original volume: `circleup-backend_postgres_data`.
- Pinned PostgreSQL 17.7 image: `postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd`.
- Physical preservation archive: **87,777,280 bytes**, SHA-256 `ebc1b97b9e6f804a783044c954d573a275288b877fd48f4d2ee15e26c227b460`.
- Source manifest: **1,574 regular files**, SHA-256 `72e954c2d29d1918b234ca31dc0de419c52d3a3ca93a47972b97b2f2b89f1767`.
- Every restored copy file matched that manifest **before PostgreSQL startup**. All file/directory types, numeric ownership and modes matched the read-only original, including 999:999 ownership and 0700 core directories. No source symlinks, stale postmaster PID or recovery marker appeared.
- Final original content hashes and ownership/modes still matched. Source accesses used only verified read-only mounts; the original service was never started or connected to.

The physical archive was restored only into a uniquely named operation-owned disposable volume. Extraction used a network-disabled, read-only-root helper with narrowly reviewed CHOWN/DAC_OVERRIDE/FOWNER capabilities and no original mount. The server itself ran as 999:999 with **all capabilities dropped**, no-new-privileges, read-only root, only its copy data volume writable and an ephemeral Unix-socket directory.

## Copy startup and live identity

| Item                          | Actual result                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| Validated copy volume         | `circleup_phasea_copy_14e1dcfdf5ff47218d163b924ba95511`                                           |
| Validated copy container      | `circleup-phasea-14e1dcfdf5ff`                                                                    |
| Original offline identifier   | `7700377417857826854`                                                                             |
| Live physical-copy identifier | `7700377417857826854` — expected for a byte-faithful physical clone                               |
| PostgreSQL                    | 17.7 (Debian 17.7-3.pgdg12+1); not in recovery                                                    |
| Recovered database / role     | circleup / circleup                                                                               |
| Entry point                   | Direct PostgreSQL binary with the existing data directory; Docker initialization scripts bypassed |
| Network / ports               | Docker network none; zero published ports; SQL via container-local Unix sockets only              |
| Final state                   | Stopped cleanly, process exit 0, shutdown confirmed in PostgreSQL log; container/volume retained  |

No initdb, pg_resetwal, pg_upgrade, automatic repair, source configuration edit, checksum enablement or migration occurred. There was no application or worker container. PostgreSQL's normal copy-only startup/shutdown/WAL/statistics writes were expected; they never reached the original volume.

## Recovered data, history, catalog and privileges

Read-only, repeatable-read SQL snapshots verified the actual recovered database before backup. Every original application table was fingerprinted, not assumed empty. The recovered source was checked again after the reviewed restart and after logical restoration.

| Check                            | Result                                                                                                                                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Applied migration records        | **12**, complete, no rollback/incomplete record; every name/checksum matches its historical local file                                                                                                                   |
| Historical migration rows        | All twelve private row fingerprints match the last verified live migration-twelve evidence                                                                                                                               |
| Application data                 | **55 table fingerprints match prior live evidence exactly**; one AuthRateLimit row, all other application tables empty; no newer application record found                                                                |
| Relations / columns              | 55 application tables plus migration-history table; **512 columns** across all 56 tables                                                                                                                                 |
| Constraints                      | **303 validated constraints**                                                                                                                                                                                            |
| User-defined SQL guards/triggers | **87**, enabled in their expected origin mode; definitions match prior evidence                                                                                                                                          |
| Internal FK triggers             | **616**, enabled; compared by owning table/constraint/function/event/deferral semantics rather than generated OID-bearing names                                                                                          |
| Indexes                          | **180**, valid, ready and live; definitions/comments captured and compared                                                                                                                                               |
| Public functions                 | **64** definitions plus owner, ACL, security/volatility/strictness/configuration metadata captured                                                                                                                       |
| Enum types / labels              | **31 types / 113 labels**, exact values and order retained, including separate native-array coverage                                                                                                                     |
| Ownership                        | Database and application tables owned by circleup; public schema owned by pg_database_owner with its existing ACL                                                                                                        |
| Development role                 | circleup is a login superuser with create-role/create-database, replication and bypass-RLS powers; **not a production least-privilege certification**                                                                    |
| Unsupported objects              | Fail-closed inventories found no unexpected custom collation/operator/opclass/opfamily/rule/event-trigger/foreign/transform/publication/subscription/extended-statistics/standalone-composite/nonfunction-routine object |

Snapshots also cover columns/defaults/nullability/collations/ACLs, schema/table/default privileges, role memberships/settings, public type ownership/ACLs, policies, extensions, comments and function security. Physical OIDs/filenodes, generated internal-trigger names and transient statistics are not logical-restoration equality targets. No arbitrary normalization of object definitions, ACLs, casts, collations or constraint metadata was introduced.

Database `circleup` has UTF8 / en_US.utf8 libc collation, recorded collation version 2.36. No collation-version warning or unexpected startup error occurred; no collation metadata was refreshed. The only installed extension was plpgsql. Existing high development-role privileges were reported, not changed.

## Fresh logical backup and actual restore

A fresh custom-format pg_dump was streamed from the validated copy into a private host artifact, owner-restricted with file mode **0600**, beneath a private **0700** directory outside Git. No password was placed in CLI arguments, environment overrides or reports; existing local authentication was used without HBA/credential changes.

| Evidence                        | Actual result                                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Archive format                  | PGDMP custom header and readable pg_restore archive listing                                                                      |
| Archive bytes                   | **326,739**                                                                                                                      |
| SHA-256                         | `b79f52c1a54898953f25c9c3142904bede875d0e33220108863560b54570cc0f`                                                               |
| Table-data entries              | **56**, including migration history                                                                                              |
| Actual restore destination      | `phasea_restore_14e1dcfdf5ff47218d163b924ba95511`, a second operation-owned disposable database inside the isolated copy cluster |
| Restore behavior                | Completed with exit-on-error; owners and privileges retained; no no-owner/no-privileges shortcut                                 |
| Data and history                | Every application fingerprint and all twelve complete migration-history rows match the recovered source                          |
| Source preservation             | Recovered circleup data, history and captured catalog remain unchanged after backup/restore                                      |
| Raw restored catalog difference | Constraint definitions only: exactly the five already reviewed CHECK renderings below                                            |
| Acceptance                      | Full captured logical catalogs match with existing five exact rules; **zero new exceptions or unexplained differences**          |

The five differences were:

1. Notification.notification_email_state
2. Notification.notification_inapp_state
3. OutboxEvent.outbox_status
4. StoredFile.file_type_allowlist
5. TaskCommentReport.cu013_comment_report_status

The existing comparator file was unchanged. It still checks each exact accepted definition and preserves all other row properties. No generic cast normalization, extra allowlist, metadata omission to make a difference pass, guard change or data repair was applied.

The restore used a second **database on the copy instance**, not a second independent PostgreSQL instance. The physical archive supplies copied global roles; rebuilding credentials/global roles on a fresh cluster was not tested. Original-volume startup and cross-cluster/production disaster recovery remain separate reviews.

## Relation/index coverage and limitations

All existing application rows were read and fingerprinted, then dumped and actually restored. Restoration reconstructed indexes and validated the captured schema/constraints; source/restored trigger modes and index validity/readiness/liveness matched. The source control and shutdown checkpoint were previously read successfully, and unchanged physical files were independently verified before copy boot.

**Not executed:** exhaustive physical heap/index page checking. Data page checksums are disabled (version 0), and amcheck is not installed. Neither was enabled/installed; no schema mutation or repair was used to obtain a check. A successful logical dump/restore does not prove every original index or unused page is physically sound. These limits qualify the recovery recommendation and keep production recovery/operational gates open.

No unrestricted backend regression suite was run for this infrastructure-only Phase A. The prior 508-test A.1 run remains prior implementation evidence, not a new recovery-test total. No synthetic users or application fixtures were inserted.

## Stopped attempts and reviewed tooling corrections

All stops and their evidence were retained. They were independently classified as operation-tooling issues, not accepted source/data/schema discrepancies:

1. **Before extraction startup:** Docker represented the three requested capabilities with canonical CAP_ names. Exact-set comparison against abbreviated request names stopped the helper in created state. It never ran. The reviewer verified that no extra capability existed, and approved requesting those same three exact canonical names; equality was not weakened. A fresh operation/copy volume was used.
2. **After a successful copy boot:** the historical Node PostgreSQL driver had stored name-array enum output as PostgreSQL array text, while the SQL-to-JSON wrapper produced JSON arrays. All 31 types and 113 values/order were independently shown identical. The reader was corrected to request the exact previous text output, while adding native-array coverage. Strict equality and all CHECK rules stayed unchanged. The stopped copy/evidence were retained and a fresh operation used.
3. **After successful full read-only validation:** my pg_dump invocation incorrectly used --file=-. It attempted a literal '-' file, and the read-only container root blocked creation. The copy was stopped; the zero-byte host artifact and stderr were retained. The reviewer approved omitting the incorrect option to stream stdout. A guarded copy-only resume required fresh original/archive/control/isolation checks and unchanged complete read-only snapshots before the successful backup retry. No application/source data was repaired or discarded.

Any actual source, identity, data, schema or integrity discrepancy would still require stopping. No new unexplained restored-catalog difference was accepted.

## Custody and cleanup status

**Retained, not deleted:**

- The validated copy volume/container above, cleanly stopped, containing both recovered circleup and the restored disposable database.
- Earlier stopped copy `circleup_phasea_copy_7dd19f1a18b94b348f7b723d405178b0` / container `circleup-phasea-7dd19f1a18b9` for the enum-reader stop.
- Empty pre-start attempt volume `circleup_phasea_copy_3d912b85f28f493f9eec1610843717d1`; its extraction helper never started and was removed.
- Original physical preservation archive, fresh logical archive, earlier backups, snapshots, failed artifacts and independent review records, all private outside Git with restrictive access.

Temporary operation-owned inspection/extraction helpers were removed. No recovery volume, original volume or backup was deleted, renamed or replaced. Retained disposable data is sensitive recovery material, not anonymous test data; cleanup/disposal must follow explicit ownership guards and reviewed custody policy after user review. No numerical retention period or indefinite retention is approved.

## Recommendation and next authorization boundary

**An isolated original-volume startup can reasonably be proposed for separate authorization.** Phase A establishes a byte-faithful original copy and a fresh logical backup that was actually restored with matching records/history/catalog. Independent automated outcome review passed, with the physical-page/global-role limitations above.

Before any original write, reverify current source identity/file hashes, no consumers, image/context, both recovery artifacts/custody and accepted copy evidence. Review the exact direct-postgres/external-original-volume/no-network configuration from the prior investigation. Normal original-volume startup writes WAL/control/pid/statistics even if SQL is read-only; that requires a new explicit authorization. Keep application/worker clients disconnected and host ports unpublished for initial validation.

This Phase A result authorizes **no** original service startup, port 5432 exposure, migration thirteen, privacy intake, A.2, provider, production or frontend work. The original stopped migration-thirteen report remains unchanged. All legal/security/notice/retention, production privilege/secret/KMS, dependency-toolchain and operational release gates remain open.

Documentation/static verification passed: repository-configured Prettier, Git whitespace checks and 50 local documentation links. All 248 captured application/schema/migration/script/test/config files remain checksum-unchanged, including the original stopped migration report's separate protected hash. Final Docker checks found zero original-volume consumers and zero port-5432 listeners, three retained owned volumes and two retained stopped copy containers. Private evidence directory/files retain 0700/0600 ownership protection.
