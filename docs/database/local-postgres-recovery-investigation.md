# Local PostgreSQL availability — read-only investigation and recovery recommendation

2026-11-01, America/Los_Angeles. **Original cluster identified offline; service not started; recovery not executed.** Migration thirteen and privacy intake remain disabled/unapplied. The [original stopped migration-thirteen preflight](local-migration-13-preflight.md) is preserved byte-for-byte. This investigation does not authorize resuming that migration procedure.

## Findings and actual cause evidence

The current Docker inventory has no original repository PostgreSQL container, including stopped containers. Available Docker Desktop backend logs identify the previously recorded container and show:

- The retained control file reports a clean `shut down` state and last modification at **2026-10-30 12:17:47 PDT** (19:17:47 UTC).
- At **2026-10-30 12:17:48 PDT**, Docker Desktop removed that container's localhost:5432 forwarding, released its directory registration and logged the container as unregistered.
- The expected data volume remains present. Its files identify the same original PostgreSQL cluster.

**Established:** the original runtime was unregistered and its forwarding withdrawn immediately after the recorded clean-shutdown control-file time. **Not established:** who initiated shutdown, which command/API caused it, the later exact container-deletion event or the reason for the missing container. Unregistration alone is not proof of a particular `docker rm`, Compose down, prune or daemon-reset command. No cause is inferred from timing alone.

Ten available relevant Docker Desktop backend log files were examined; the retained daemon event query returned eight events, none explaining the original container removal. Original container stdout/service logs are unavailable through Docker because that container is absent. Matching daemon records, file hashes and selected metadata are retained privately. Log retention is incomplete; absence of an event is not evidence that an action never happened.

## Docker, Compose and volume provenance

| Evidence                   | Result                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current Docker context     | desktop-linux; local Unix-socket endpoint, matching the prior recorded context name                                                                                 |
| Current daemon             | docker-desktop, Docker Engine 29.6.2; daemon identifier captured privately                                                                                          |
| Historical daemon identity | No prior daemon-ID attestation found in the reviewed migration-twelve manifest; continuity of daemon identity is not claimed                                        |
| Compose                    | Repository compose.yaml resolves project circleup-backend, postgres service, pinned PostgreSQL 17.7 bookworm, circleup database/role and 127.0.0.1:5432 publication |
| Volume                     | circleup-backend_postgres_data; local driver and local scope; created 2026-10-24; labels match Compose project circleup-backend and volume postgres_data            |
| Mountpoint                 | Local Docker VM volume mountpoint inspected and recorded privately; inspection used the named Docker volume, not an assumed host path                               |
| Pinned image               | postgres:17.7-bookworm; local image and repository digest match the previously verified image                                                                       |
| Existing runtime           | No original PostgreSQL container or TCP 5432 listener; the live database/role/client state cannot be reconfirmed                                                    |

There is no observed Compose-project or context-name mismatch. These metadata observations do not establish that no historical Docker reset/context change ever occurred. The offline cluster identifier is the stronger identity evidence.

Exact reviewed image digest:

`postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd`

## Read-only data-directory and cluster inspection

Inspection helpers were isolated with **network none**, a read-only container root, no capabilities, no-new-privileges and one strictly read-only retained-volume mount. The normal PostgreSQL Docker entrypoint was bypassed; helpers ran only inspection/archive tools. PostgreSQL was never started. Original data ownership remained 999:999 with mode 0700 on the data directory and inspected core directories.

The first helper was rejected **before startup** because the image's VOLUME declaration added an unintended writable anonymous mount separate from the original read-only mount. Its inspect evidence was preserved; only that newly created helper and its empty anonymous artifact were removed. The corrected helpers explicitly mounted the retained volume read-only at the image-declared data path, and their mount/network/root/entrypoint safeguards were inspected before execution. No helper mounted the original volume read-write and no initdb was run.

| Offline check               | Finding                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG_VERSION                  | 17                                                                                                                                                 |
| Observed system identifier  | **7700377417857826854**, exactly matching the original verified cluster identifier                                                                 |
| pg_control/catalog versions | 1700 / 202406281, compatible with PostgreSQL 17                                                                                                    |
| Inspection binary           | Exact prior pinned PostgreSQL 17.7 image; stored PG_VERSION alone does not identify a historical minor patch                                       |
| Control-file state          | Clean shut down; no control-file CRC warning                                                                                                       |
| Structure                   | Expected base/global/WAL/transaction/multixact directories and configuration files present                                                         |
| Process/recovery markers    | No postmaster.pid, backup_label, recovery.signal or standby.signal found                                                                           |
| External links              | No symlinks; no external tablespace/WAL link was observed                                                                                          |
| Checkpoint WAL              | Required checkpoint record readable by pinned pg_waldump and identified as CHECKPOINT_SHUTDOWN; scope is one checkpoint, not all WAL               |
| Page checksums              | Version 0: disabled. Offline page-checksum validation is unavailable; checksums were not enabled/changed                                           |
| Configuration dependencies  | No active include/external-path/preload/recovery-command references found in the two inspected configuration files; values/contents remain private |

**Identity is positively established offline. Full logical/data-page integrity is not yet established.** Clean shutdown, a valid control file and one valid WAL checkpoint support recoverability but cannot prove every relation/index page is sound. No SQL server connection, migration-history query, application-row inspection, amcheck, logical restore or recovery boot was performed. Treat the current contents as potentially valuable; do not assume they still contain only the one rate-limit row seen in the older live evidence.

## Preservation, hashes and custody

The source had no container consumer before copying. A fresh offline POSIX archive was streamed from the read-only volume to a private directory **outside Git**, owned by the current user, directory mode 0700 and artifact mode 0600. No original volume write, replacement, rename or restoration occurred. The archive includes private database/configuration bytes and must be handled as sensitive recovery material; it is not a public artifact. Private locations are intentionally omitted.

| Artifact                            | Verification and scope                                                                                                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh physical preservation archive | **87,777,280 bytes**; SHA-256 `ebc1b97b9e6f804a783044c954d573a275288b877fd48f4d2ee15e26c227b460`                                                                                                                             |
| Source file manifest                | **1,574 regular files**, SHA-256 of manifest `72e954c2d29d1918b234ca31dc0de419c52d3a3ca93a47972b97b2f2b89f1767`; before/after source hashes identical                                                                        |
| Independent archive verification    | Every archived regular file matches its source SHA-256; 28 directory entries; 85,304,757 logical file bytes; no duplicate/unsafe archive paths or unexpected entry types                                                     |
| Retained older logical archive      | **326,598 bytes**; SHA-256 `ae80992d096e0b453754880c714a339d2bc523c23035ccdeff9f83ac74a328c7` matches its prior manifest; current ownership/0600 permissions checked; pg_restore --list succeeded with 56 table-data entries |
| Older archive limitation            | It predates migration twelve and is not the current offline cluster's recovery point. It was not restored over anything or substituted for a fresh copy                                                                      |

The physical archive is a **verified byte-preservation copy**, not yet a proven logical recovery point. A reviewer must approve its custody and a disposable copy-boot/restore-validation exercise before using it as the prerequisite for original-volume startup. No encryption, indefinite retention, legal retention period or successful recovery drill is claimed. Protect artifact access, disposition and off-host custody under separately approved operational policy.

## Exact proposed recovery procedure — NOT EXECUTED

**Separate authorization is required.** The owner's Phase 4 explicitly says: “Do not execute this recovery step unless its write implications and volume preservation safeguards have been explicitly approved.” Investigation and read-only preservation are complete; neither a disposable PostgreSQL boot nor original-volume startup was executed. Full data integrity remains uncertain, so original-volume recovery is **not cleared**.

### A. Authorize and validate an independent recovery copy first

1. Reverify context/daemon, expected volume labels and absence of any volume consumer; re-read PG_VERSION/control identity/clean state. Compare fresh source hashes with the retained manifest. A change, unexpected process marker, external dependency or identity mismatch stops the procedure and requires a new reviewed preservation point. Verify both archive checksums/permissions before use.
2. Have an independent operator/reviewer inspect the preservation manifest, copy provenance, secret-handling and plan. Approve writing **only a uniquely named disposable copy volume**, plus private recovery artifacts. Do not mount the original volume read-write, change its ownership or restore into it.
3. Create that new empty operation-owned copy volume and restore the current physical archive into it, preserving numeric PostgreSQL ownership/permissions. Verify all restored file hashes against the manifest **before starting it**. Never use the older logical archive as a replacement for the original retained volume. Missing/inconsistent files stop the trial; no initdb, pg_resetwal, pg_upgrade, guard change or destructive repair.
4. Start the copy using the exact image digest, direct `/usr/lib/postgresql/17/bin/postgres -D /var/lib/postgresql/data` entrypoint, user postgres, read-only root, the **copy volume only** read-write and a writable ephemeral socket directory. Use network none, no host ports and no application/worker containers. Bypass docker-entrypoint.sh so missing PG_VERSION fails instead of initializing a new cluster. PostgreSQL startup writes control/WAL/pid/statistics to this disposable copy; that implication needs the copy-boot authorization.
5. Through container-local Unix sockets, first issue read-only SQL transactions: verify system identifier, database/role/version, expected twelve migration checksums and complete history, schema, enabled SQL guards/constraints/indexes/privileges, row counts and private fingerprints. Compare with prior evidence without assuming no intervening data changes. Unexpected migrations, corruption, recovery errors, changed historical checksums or unexplained schema differences stop the trial. Do not reset/discard data to match the older snapshot.
6. Produce and verify a fresh private logical backup from the recovered copy. Actually restore it into another operation-owned disposable destination and compare full catalog, rows and migration history, retaining only the existing five exact reviewed CHECK-rendering exceptions. Any new unexplained difference stops. Additional page/index validation requiring extensions or writes needs explicit copy-only review; no automatic extension installation or checksum setting change is allowed. Record the limits of validation and obtain independent acceptance of the recovery point.
7. Stop the trial copy cleanly, retain evidence/artifacts privately and clean up only explicitly owned disposable resources under the approved custody plan. No migration thirteen or privacy fixture is part of this recovery trial.

### B. Obtain explicit approval before the first writable original-volume startup

After A succeeds, present the exact private Compose configuration and copy-validation evidence for approval. It must use the **original existing external volume**, exact image digest and direct postgres entrypoint; no init scripts, build, pull, migration command or restore. Marking the volume external must make a missing volume a hard failure rather than automatic creation.

The following is a configuration contract for the **initial isolated original-service startup**, not a command run by this investigation:

```yaml
name: circleup-backend
services:
  postgres:
    image: postgres:17.7-bookworm@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd
    pull_policy: never
    user: postgres
    entrypoint: [/usr/lib/postgresql/17/bin/postgres]
    command:
      - -D
      - /var/lib/postgresql/data
      - -c
      - listen_addresses=
      - -c
      - unix_socket_directories=/var/run/postgresql
    network_mode: none
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    tmpfs:
      - /var/run/postgresql:rw,noexec,nosuid,size=1m,mode=1777
    volumes:
      - type: volume
        source: postgres_data
        target: /var/lib/postgresql/data
        read_only: false # FIRST ORIGINAL-VOLUME WRITE: requires explicit approval
volumes:
  postgres_data:
    external: true
    name: circleup-backend_postgres_data
```

The proposed standalone configuration passed `docker compose config` parsing and explicit network/entrypoint/external-volume checks; it was not used to create or start a service container. This must be a reviewed standalone recovery configuration, not casually merged with the normal Compose file (which would retain its published port). It deliberately supplies no password or initialization variables. Existing authentication files remain authoritative; an authentication failure stops investigation rather than weakening HBA or resetting credentials.

1. Before creating/starting anything, inspect the resolved configuration privately and validate it: exact project/service/image, external retained volume, no published ports/network, no app/dependency startup, no initialization/migration hooks. Inspect the created container's actual mounts and entrypoint **before** starting it. Recheck source hashes/identity/clean state and the accepted recovery copy; any discrepancy stops.
2. After explicit approval of original writes, start only this PostgreSQL service, with no dependencies/build/pull. Normal startup will write the original control/WAL/checkpoint/pid/statistics files even without application queries. Those writes cannot be called read-only or undone merely by stopping the container. The verified recovery copy must already exist.
3. Keep networking disabled. Reverify the live original cluster identity, exact twelve migration checksums/history, catalog/guards/privileges and application fingerprints against the independently recovered copy using read-only SQL. No customer/request fixtures, DDL, migration thirteen or privacy activation. Failure means preserve evidence and stop safely; do not automatically restore an old archive, reset or repair.
4. Only after identity/data checks and a separate client-exposure review, plan restoration of the normal **127.0.0.1:5432-only** listener. Require application/worker clients to remain stopped/disconnected during verification; do not kill unknown processes or admit reconnecting clients without approval. Changing container publication/networking may require clean stop/recreation and another normal writable startup, included explicitly in that approval. Continue using the direct non-initializing entrypoint and external original volume. Do not run a general Compose up that could start application services.
5. Reverify TCP-to-container cluster identity, role/database, no competing clients and privacy-disabled environment. Capture a new live private backup/recovery baseline. This completes availability recovery only; resume migration-thirteen preflight solely under its separate controlled authorization, from the beginning. No migration or intake activation is bundled into recovery.

## Remaining uncertainties, boundaries and recommendation

- The shutdown/removal initiator and command remain unknown; current context-name agreement is not historical daemon continuity proof.
- Clean control/WAL evidence and exact cluster identity make recovery **appear feasible**, but disabled page checksums and no clone/SQL validation leave logical/index/page integrity and current migration/data state unverified.
- Offline archive custody is established locally, but independent review and actual copy-boot/logical restore validation are pending. Prior logical archives may omit changes after their capture; no archive may overwrite the retained original here.
- Starting PostgreSQL, restoring a copy or exposing a listener has write/client-access implications and requires separate approval. No real-data intake, provider, staff privacy capability, A.2, frontend or unrelated feature is authorized.
- Existing production/legal/notice/retention/backup recovery, least privilege, secrets/KMS, dependency-tooling and operational gates stay open. The previous 508-test result remains prior implementation evidence; no regression suite or migration ran in this investigation.

Recommendation: approve the independently reviewed **copy-only validation** scope first. Approve isolated original-volume startup only after that succeeds and the exact write safeguards are accepted. The original stopped migration report remains unchanged.
