# Controlled local migration thirteen — STOPPED at target identification

2026-11-01. Requested migration: `20261101000100_privacy_review_intake`. **NOT DEPLOYED.** The safety prerequisite of positively identifying the live repository Compose PostgreSQL cluster could not be met. No database connection, database write, service startup/recreation, volume mount/change, migration, reset, restore or provider activation occurred.

## Verified read-only configuration and infrastructure observations

| Item                               | Actual observation                                                                                                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository                         | circleup-backend; existing compose.yaml reviewed                                                                                                                                                   |
| NODE_ENV                           | development                                                                                                                                                                                        |
| Configured host/port/database/role | localhost / 5432 / circleup / circleup; these are configuration values, not live-server verification                                                                                               |
| Compose definition                 | Project circleup-backend; service postgres; pinned postgres:17.7-bookworm; loopback 127.0.0.1:5432; expected postgres_data mount                                                                   |
| Docker connection                  | Current desktop-linux context, local Unix socket; matches the previous operation's context name                                                                                                    |
| Compose runtime                    | `docker compose ps -a` returned no containers; Docker's all-container inventory contains no repository PostgreSQL container                                                                        |
| Host listener                      | Read-only listener inspection found no PostgreSQL listener on TCP port 5432                                                                                                                        |
| Expected volume                    | circleup-backend_postgres_data exists; local driver/scope; created 2026-10-24; labels identify Compose project circleup-backend and volume postgres_data                                           |
| Cluster and server                 | **UNVERIFIED:** no live container/TCP server to match against the previously recorded cluster; no current PostgreSQL version, recovery state, database role or active-client verification possible |
| Privacy intake                     | PRIVACY_REVIEW_SYNTHETIC_ENABLED is unset, so defaults false; test-mode/test-namespace restrictions remain unchanged                                                                               |

Volume existence and labels do **not** prove the contents belong to the prior cluster, that data is intact or that a new container would attach safely. The volume was not mounted or read, and no replacement database was initialized. The cause of the missing container is not established; data loss is not inferred. The prior successful twelve-migration deployment remains historical evidence only.

The twelve local migration files still match the hashes retained from the successful migration-twelve operation. This verifies files on disk, **not current database migration history**. Migration thirteen's exact SQL was read and still matches its accepted SHA-256:

`e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899`

It adds the approved request table/indexes/FKs/CHECKs and new-table time/immutable/deferred-audit guards. It does not change the original twelve migrations. Its prior [disposable implementation evidence](../privacy/cu-be-014a1-completion.md) remains separate from this stopped deployment.

## Procedure outcome and unexecuted gates

| Gate                                                                        | Outcome                                                                          |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Configuration, Compose definition, local Docker context and volume metadata | Inspected read-only                                                              |
| Positive live cluster identity / current server version / active clients    | **BLOCKED — target runtime absent**                                              |
| Current schema/data/history/checksums/SQL guards/indexes/privileges         | **NOT RUN** — no verified live target                                            |
| Fresh custom-format backup / listing / restrictive permissions / SHA-256    | **NOT RUN** — no fresh backup was created; previous backups were not substituted |
| Actual restore, full catalog/data/history equivalence                       | **NOT RUN**                                                                      |
| Restored and independent-reference migration-thirteen rehearsals            | **NOT RUN**                                                                      |
| Disposable negative writes, supported drift/status/no-op and adapter probes | **NOT RUN in this operation**                                                    |
| Configured local deployment / thirteen-migration verification               | **NOT RUN; migration thirteen was not applied**                                  |
| Post-deployment unrestricted regression                                     | **NOT RUN** — no new test total is claimed                                       |

The five exact reviewed CHECK-rendering exceptions in scripts/database/catalog-comparison.mjs were reviewed and remain unchanged. No new equivalence finding, normalization rule or comparator exception was introduced. Without an actual restored database there is no current catalog-equivalence result. The prior 508/508 unrestricted implementation run is not represented as a deployment regression pass today.

Resume only after the original repository development PostgreSQL service/volume is available and its cluster identity can be established. Recover availability without initializing a replacement, deleting/replacing the retained volume or restoring over the configured target under this stopped procedure. Then repeat the complete identity/client/catalog/history/privilege inspection, fresh private backup, actual restore and unchanged-comparator/reference rehearsals before any deployment. No step is waived by configuration labels or prior test results.

## Separate dependency-security evidence

The retained CU-BE-014A.1 audit reported **ten moderate affected development-tooling package entries**, propagated from minimatch globparts amplification ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)). Installed package versions were read locally during this preflight; the advisory feed was **not refreshed** after the safety stop. These are not ten independently established production vulnerabilities. Prior production-only audit reported zero findings; that is prior evidence, not a new production-security certification.

| Affected package                     | Installed version | Exposure/relationship                                                                   |
| ------------------------------------ | ----------------- | --------------------------------------------------------------------------------------- |
| minimatch                            | 10.2.6            | Transitive glob-processing root advisory; retained audit affected range is below 11.0.1 |
| eslint                               | 10.13.0           | Direct development dependency, propagated finding                                       |
| typescript-eslint                    | 8.72.0            | Direct development dependency, propagated finding                                       |
| @eslint-community/eslint-utils       | 4.10.1            | Transitive development-tooling entry                                                    |
| @eslint/config-array                 | 0.23.5            | Transitive development-tooling entry                                                    |
| @typescript-eslint/eslint-plugin     | 8.72.0            | Transitive development-tooling entry                                                    |
| @typescript-eslint/parser            | 8.72.0            | Transitive development-tooling entry                                                    |
| @typescript-eslint/type-utils        | 8.72.0            | Transitive development-tooling entry                                                    |
| @typescript-eslint/typescript-estree | 8.72.0            | Transitive development-tooling entry                                                    |
| @typescript-eslint/utils             | 8.72.0            | Transitive development-tooling entry                                                    |

Risk: potential denial of service in development/CI glob processing; exact exposure to untrusted patterns/inputs needs review. The retained audit suggests eslint 4.0.0 or typescript-eslint 8.14.0 as fixes, both downgrades from pinned versions rather than reviewed compatible remediation. Its “fix available” metadata is not an implementation approval. A patched transitive dependency or compatible upstream release requires dependency/engine/peer compatibility review and regression validation; do not force an override or downgrade during migration. No dependency or lockfile was changed.

## Preserved release boundaries and validation

Privacy intake remains fail closed outside explicitly enabled synthetic test environments. Production and real-data intake require approved purpose/notice/basis, field retention/disposal/access, runtime grants, security/abuse/log controls, migration/recovery and operational sign-off. Existing provider/KMS/secret/backup/hold/export and frontend-consumer gates remain open. A.2 and unrelated features were not started.

This operation changes only this report and the Backend Exit-Gate Register. Repository-configured formatting, local report links and Git whitespace are checked separately; no database or runtime test pass is claimed. No private backup location, credentials or operational secret is published.
