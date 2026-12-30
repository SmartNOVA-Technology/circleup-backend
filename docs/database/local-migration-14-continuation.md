# Controlled local migration fourteen — readiness continuation stopped

2026-11-07, America/Los_Angeles. The owner authorized a bounded disposable-readiness correction, fresh controlled preflight, actual restoration, independent rehearsal and conditional deployment of `20261107000100_lifecycle_compatibility_foundation`. **Migration fourteen was not deployed. The original configured database remains at thirteen complete migrations.**

This continuation stopped at the permanent-server readiness gate. The authorization requires stopping if any mandatory safety gate fails, without automatic repair or further deployment. No correction/retry was made after this stop. The [original stopped preflight](local-migration-14-preflight.md), [migration-thirteen evidence](local-migration-13-resumed.md), [Phase B](recovery-phase-b-validation.md), [foundation implementation report](../privacy/cu-be-014a201-completion.md), [contract](../privacy/CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) and previous private artifacts remain preserved. See [exit gates](../governance/BACKEND-EXIT-GATES.md).

## Reviewed correction and changed files

The previous stop arose because a single `pg_isready` success could observe the image's temporary initialization server. A new bounded startup helper requires all of:

- Exact owned container, labelled volume, image and operation identities; running container, loopback-only listener and no original-volume mount.
- Initialization-complete marker, exact permanent executable `/usr/lib/postgresql/17/bin/postgres` and postmaster PID 1.
- Authenticated read-only TCP identity: expected database/role/version, non-recovery state, distinct disposable system identifier, server start time and server port.
- A second independent authenticated connection on a later observation returning the identical server identity.

Polling is bounded to 100 observations with an explicit 100 ms polling interval, plus bounded connection/query timeouts. It records attempts and only applies to startup waiting, never to retrying a failed restore/catalog/migration gate. Ownership or authenticated-identity mismatch denies immediately. No arbitrary long sleep or unlimited retry is added.

Public orchestration/test changes:

| File                                                    | Change                                                                                                                                                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/database/disposable-readiness.mjs`             | Pure owned/permanent-process predicate and bounded independent-connection startup waiting                                                                                                                       |
| `test/disposable-readiness.test.js`                     | Thirteen focused cases for temporary→transition→permanent observations, ownership/network/mount refusal, missing initialization, bounded exhaustion, changed/recovering identity and initial connection waiting |
| `scripts/database/run-all-tests.mjs`                    | Adds the thirteen readiness cases to the unrestricted runner without removing existing suites                                                                                                                   |
| This report and `docs/governance/BACKEND-EXIT-GATES.md` | Actual stopped-continuation evidence and remaining gates                                                                                                                                                        |

Operation-local orchestration, process observations, snapshot tools and write/startup probe definitions were copied into a new ignored continuation cache; private evidence was created outside Git. The previous operation's cache, pointer, archive, stopped container and volume were not overwritten. No application code, schema, migration, package/lockfile, original recovery service, authentication or network configuration was changed.

**Correction status: incomplete in the live Docker observer.** The bounded helper's focused tests pass, but actual permanent readiness failed because of the process-probe defect below. No live stable-server, successful restore or deployment is inferred from unit success.

## Fresh source and retained-evidence gates — passed

Fresh Docker provenance, read-only host TCP identity and complete container-local logical snapshots passed:

| Item                       | Verified result                                                                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment                | NODE_ENV **development**; configured localhost:5432 database/role **circleup**                                                                                                                     |
| Original identity          | **7700377417857826854**, PostgreSQL **17.7 (Debian 17.7-3.pgdg12+1)**, not in recovery                                                                                                             |
| Pinned image               | `postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd` and accepted image ID                                                                                           |
| Provenance                 | Accepted **desktop-linux** local Unix-socket context/daemon, original recovery container ID, exact Config/HostConfig/image/mounts                                                                  |
| Volume/listener            | Original **circleup-backend_postgres_data**, same provenance and sole accepted consumer; exactly **127.0.0.1:5432** published                                                                      |
| Clients                    | No competing configured-database clients, matching application/worker process or unexpected running service                                                                                        |
| History/pending            | All **thirteen complete history rows/checksums** equal accepted migration-thirteen evidence; fourteen SQL files, only migration fourteen pending                                                   |
| Data                       | All **56** application-table fingerprints equal accepted evidence: one AuthRateLimit row, all other application tables empty                                                                       |
| Guards/catalog             | Complete captured logical catalog unchanged; **312 validated constraints**, **90 enabled user triggers**, **624 enabled internal FK triggers**, **184 valid/ready/live indexes**, **67 functions** |
| Activation                 | Resolved compatibility reads **false**; privacy intake, storage/scanning/email/bootstrap providers disabled, credential gateways unconfigured; no setting changed                                  |
| Previous backup            | Prior 334,591-byte archive SHA-256 `b6dfbd633944c07890f8bb5ec99f1b82cc58f4a632bfa132d267c447a3801222` and restrictive ownership/permissions reverified                                             |
| Previous failed disposable | Identified as the prior operation's stopped, labelled container with its sole original operation-owned volume; retained, not restarted or removed                                                  |

Migration fourteen still exactly matches approved SHA-256:

`b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b`

All historical migration SQL and previous execution reports remain unchanged. Full source catalog/data/history were read again after the readiness stop and equal the continuation's initial snapshot. No user/workspace/session or historical timestamp changed. This is logical and configuration preservation, not a physical-byte immutability claim for a running PostgreSQL cluster.

## New private backup — verified, not restored

A fresh custom-format backup was created independently of the retained previous archive:

- **334,591 bytes**, PGDMP header verified.
- SHA-256 `7ed6d312a643dec3db6ff4545d4d81eac2005cce3091724695f06970b2c23b96`.
- Archive listing passed with **57 table-data entries**.
- Current-user ownership, directory **0700** / file **0600**, checksum and custody verified again after the stop.
- Archive, private manifests, observations and logs retained outside Git. No private backup path, credential or operational secret is published.

Actual restoration was **not attempted**: no disposable rehearsal database was created. Archive listing and hash success do not prove this archive restores. The five approved exact CHECK-rendering equivalents remain unchanged; no restored comparison or new equivalence/exclusion occurred.

## Actual live readiness failure and root cause

The new operation-owned disposable instance started on a new labelled volume and random loopback port, without mounting the original volume. PostgreSQL logs show both temporary initialization startup and final PID 1 startup. All **100** observed candidates remained false, so the helper correctly stopped. **Zero authenticated readiness connections occurred.** No stable-server identity was accepted.

Read-only diagnostics established the observer defect:

| Probe                                                      | Actual outcome                                                                                                                                                       |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `readlink --verbose /proc/1/exe` as default container root | Exit **1**, permission denied                                                                                                                                        |
| Same read-only executable probe as UID/GID **999:999**     | Exit **0**, `/usr/lib/postgresql/17/bin/postgres`                                                                                                                    |
| Read-only PID status                                       | Process name postgres; PID/TGID **1**                                                                                                                                |
| Original combined observer shell                           | Its first readlink failed without verbose diagnostics; its later `head` of postmaster.pid succeeded and returned only `1`, making the shell's final exit status zero |
| Parsed observer result                                     | Executable incorrectly parsed as `1`, PID field absent; permanent predicate stayed false                                                                             |

This is an operation-local process-probe permission/parsing defect, not evidence that the original database is corrupt or that the disposable PostgreSQL server failed to start. The strict gate refused incomplete evidence. The initial thirteen unit cases tested supplied observations and transition logic; they did not cover the Docker observer's cross-UID readlink failure/fall-through. That adapter test gap remains explicit.

No capability, Docker security setting, database guard or predicate was weakened. The same-UID read was diagnostic only: the failed readiness gate was not rerun and no authenticated readiness/restore/migration sequence followed it.

## Stop handling and unexecuted gates

The original target was reidentified read-only after the stop; all initial source data/catalog/history fingerprints matched. The new archive was reverified. Only the continuation's positively labelled disposable container was cleanly stopped after verifying its sole owned volume mount. Its stopped container/new volume are retained. The earlier stopped container/volume, original recovery service/volume and all earlier backups/copies remain intact. No Docker prune, original restart or broad cleanup occurred.

| Validation                                                                  | Actual result                                                                                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Focused readiness verification                                              | **13 passed, zero failed/skipped**                                                                                              |
| Changed-script/test ESLint                                                  | PASS                                                                                                                            |
| Fresh configured identity/catalog/data/history verification                 | PASS; thirteen applied versions unchanged                                                                                       |
| Previous/new backup custody and checksum/listing                            | PASS; neither substitutes for actual restoration                                                                                |
| Live permanent-server readiness                                             | **FAILED after 100 polls**; observer defect; zero authenticated identity connections                                            |
| Actual restore/catalog equivalence comparison                               | **Not executed**                                                                                                                |
| Restored upgrade / independent fresh reference                              | **Not executed**                                                                                                                |
| Counter write probes / disposable full application startup                  | **Not executed**                                                                                                                |
| Conditional configured deployment                                           | **Not executed**                                                                                                                |
| Post-fourteen status/drift/no-op/adapter/schema admission                   | **Not executed**; no new backend started against schema thirteen                                                                |
| Full unrestricted `npm run test:all`                                        | **Not executed after mandatory stop**; original **623/623** remains historical evidence only                                    |
| Prisma format/validate/generate, full build/typecheck/OpenAPI/socket checks | **Not rerun** after stop; no migration/deployment/runtime success claimed                                                       |
| Fresh dependency audit                                                      | **Not run**; prior nine moderate development-tooling findings and historical ten-entry evidence retained, no dependency changes |

This is one failed live continuation-readiness attempt, not a successful migration operation. The earlier stopped operation is separate evidence. No assertion, timeout or SQL integrity guard was relaxed, and no failed restore/migration gate was retried.

## Proposed reviewed correction and continuation boundary

A later explicitly authorized continuation should run the required executable read under the pinned image's verified PostgreSQL UID (the read-only 999:999 diagnostic worked), inspect each probe's exit status separately and parse structured executable/PID observations. Add adapter-level regression coverage for permission-denied readlink followed by successful PID read; it must fail explicitly rather than silently parsing PID as an executable. Require the same initialization/permanent-process/ownership predicates and two stable independently authenticated connections. Do not add SYS_PTRACE privileges, relax original security settings or accept process name alone.

**This follow-up correction is proposed, not applied after the mandatory stop.** Fresh source/client/history/catalog/backup verification, actual restore with only the five existing CHECK equivalents, restored/reference rehearsal, synthetic probes, conditional deployment and unrestricted regression must all still pass before claiming migration fourteen complete.

Keep compatibility reads false. All production migration/recovery/least-privilege, secret/KMS, privacy/legal/purpose/notice/retention/hold, backup/WAL/provider-copy custody/disposition/suppression, provider/operations/capacity/proxy/consumer gates and historical clock uncertainty remain open. No A.2-02, lifecycle execution/proof/receipt, generation advancement, additional revocation, frontend, product rename or production work began.

## Final documentation/static checks

Repository `npm run format:check`, changed-script/test ESLint and `git diff --check` passed. All **65** local links in this report and the updated register resolve. All **33** continuation-protected source/config/schema/migration/historical-evidence checksums match their fresh preflight capture. No configured deployment occurred. The readiness failure, zero authenticated readiness connections and unexecuted downstream gates remain the final outcome; these static passes do not clear them.
