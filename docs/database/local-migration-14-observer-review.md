# Migration fourteen — process observer corrected; restored-CHECK gate stopped

2026-11-07, America/Los_Angeles. Scope: the owner's “Process Observer Correction and Controlled Continuation” authorization. **The corrected observer passed focused and real Docker verification. Migration fourteen was not applied: the actual restored-catalog comparison found one unapproved CHECK rendering after the five existing exact equivalents were accounted for.** The configured development database remains at thirteen complete migrations.

This report preserves and supersedes only the current blocker status from the [first preflight](local-migration-14-preflight.md) and [second stopped continuation](local-migration-14-continuation.md). Both reports, caches, archives and stopped disposable resources remain unchanged. [Migration thirteen](local-migration-13-resumed.md), [Phase B recovery](recovery-phase-b-validation.md), [accepted foundation implementation](../privacy/cu-be-014a201-completion.md), [v1.0 specification](../privacy/CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md) retain their existing authority. The instruction to stop on a failed mandatory safety gate was followed; no automatic comparator correction, retry or deployment occurred.

## Exact observer correction

The previous observer ran `readlink /proc/1/exe` as default container root and combined its output with a subsequent successful PID read. The permission-denied executable read was masked by the last shell command's zero exit status.

The corrected observer:

1. Verifies the pinned image's PostgreSQL UID and GID separately as **999/999**, checking each command's exit status.
2. Uses distinct Docker exec argument arrays, without a shell: executable `readlink --verbose /proc/1/exe` and first postmaster.pid line, both executed as **999:999**.
3. Checks each exit status independently. A failed executable read prevents the PID command from running. The shared decoder also rejects a failed executable result even if supplied a successful PID result.
4. Accepts only the exact `/usr/lib/postgresql/17/bin/postgres` executable and PID `1`, each a single valid Linux output line. Missing/empty/malformed/extra-line fields and unexpected executables deny.
5. Waits for initialization-complete **and permanent PID 1 readiness log evidence** before process observation. Temporary initialization readiness cannot satisfy this predicate.
6. Retains exact owned container/image/volume/label and loopback/no-original-mount checks, non-recovery identity, and two independently authenticated stable SQL connections. Polling remains bounded, with diagnostics; it never retries a failed restoration/migration gate.

No Linux capability, SYS_PTRACE, privileged container or filesystem-security relaxation was introduced. The original recovered service was not modified. Running a read-only probe under the verified PostgreSQL UID changes only that diagnostic process's user.

### Changed files

| Public file                                       | Change in this operation                                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/database/disposable-readiness.mjs`       | Strict independent-result decoder and same-UID Docker process observer                                                            |
| `scripts/database/verify-disposable-observer.mjs` | Actual owned-container verification, including deliberate root-denial/masking-negative checks and stable authenticated follow-ups |
| `test/disposable-readiness.test.js`               | Retains thirteen existing cases and adds twenty adapter cases: **33 total**                                                       |
| This report                                       | Fresh readiness/source/backup/restore/stop evidence                                                                               |
| `docs/governance/BACKEND-EXIT-GATES.md`           | Current blocker and preserved historical evidence                                                                                 |

The existing unrestricted runner already includes the readiness test file; it was not changed again here. Operation-local Docker orchestration and snapshot/probe definitions were copied to a new ignored cache and private evidence directory, preserving both earlier operation caches/pointers. No application code, Prisma schema, migration, package/lockfile, authentication/network setting, original service or business rule changed.

## Executed readiness tests and live evidence — passed

**Focused verification: 33 passed, zero failed/skipped.** The original thirteen cover temporary→transition→permanent observations, wrong container/volume/image/operation ownership, unsafe listener/original mount/stopped container, bounded exhaustion, recovering or changed authenticated identity, and stable admission. Twenty added adapter cases cover permission failure masked by later success, exact UID/GID and independent command arguments, fail-before-PID behavior, missing/malformed executable/PID fields, independent PID failure and incorrect UID/GID. Changed observer/test ESLint passed.

**Actual disposable Docker observer verification passed before configured-target preflight.** A new uniquely labelled disposable container/volume used the approved PostgreSQL image and a random loopback port; it never mounted the original volume.

- Eight startup observations: **six pending, then two permanent candidates**. These are bounded startup polls, not retries of failed safety gates.
- The two permanent candidates used independently authenticated read-only TCP connections returning identical disposable cluster ID, server start time, database/role, version, port and non-recovery state.
- Intentional default-root executable probe reproduced **permission denied**. A separately successful PID probe could not mask that failure; decoding rejected it as expected. This deliberate negative test is not a failed preflight attempt.
- The corrected 999:999 executable/PID probe passed. Four ownership-negative checks rejected altered expected IDs against the real observation.
- Two further independent authenticated connections in the live verification matched the admitted identity. Across readiness and owned-instance rechecks, **eight connections with eight distinct backend PIDs** were recorded privately.
- The actual permanent executable/PID and stable cluster were checked again before disposable database creation and restore. No original-cluster connection was used for the observer tests.

The two historical readiness blockers are corrected for this observer. No equivalence or migration gate is inferred from that success.

## Fresh original-target preflight — passed

| Check                      | Actual result                                                                                                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment/target         | NODE_ENV **development**, configured localhost:5432 database/role **circleup**, successful short-lived read-only host TCP and container-local snapshots                                                                                                                                           |
| Original cluster           | **7700377417857826854**, PostgreSQL **17.7 (Debian 17.7-3.pgdg12+1)**, not in recovery                                                                                                                                                                                                            |
| Image                      | `postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd`, accepted image ID                                                                                                                                                                                             |
| Docker/recovery provenance | Accepted **desktop-linux** local Unix-socket context and daemon; exact original recovery container ID, Config, HostConfig, image and mounts                                                                                                                                                       |
| Volume/listener            | Original external **circleup-backend_postgres_data**, accepted creation/labels/mountpoint and sole original consumer; exactly **127.0.0.1:5432** publication                                                                                                                                      |
| Activity                   | No competing configured clients, matching application/worker process or unexpected running service                                                                                                                                                                                                |
| History                    | Exactly **thirteen complete checksum-matched records**, equal in full to accepted migration-thirteen evidence                                                                                                                                                                                     |
| Pending migration          | Exactly fourteen SQL files; only migration fourteen pending, unchanged approved SHA-256 below                                                                                                                                                                                                     |
| Application data           | All **56** application-table fingerprints match accepted evidence: one AuthRateLimit row and no other application rows                                                                                                                                                                            |
| Captured catalog           | Full supported logical catalog matches accepted source evidence: **312 validated constraints**, **90 enabled user triggers**, **624 enabled internal FK triggers**, **184 valid/ready/live indexes**, **67 functions**; ownership/ACL/settings/native-type and historical guard definitions match |
| Flags/providers            | Compatibility reads resolved **false**; privacy intake and storage/scanner/email/bootstrap providers disabled; credential gateways unconfigured; no setting changed                                                                                                                               |

Migration-fourteen SQL SHA-256:

`b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b`

All thirteen historical migration SQL files match the accepted source hashes. The configured schema has no foundation columns yet; the new backend was not started against schema thirteen.

## Backup custody and actual restoration

Both prior archives and both earlier stopped disposable containers/volumes were identified and reverified: current-user ownership, 0700/0600 custody, archive size/checksum, stopped container ID, labels and sole corresponding owned-volume mount. They were not restarted, removed or overwritten.

A **new** private PostgreSQL custom-format backup was created:

- **334,591 bytes**, PGDMP header verified.
- SHA-256 `dc22a7af6334aab70ee66f1f33e73c955c40a3f97546f454bad2332aaf3043e3`.
- Complete archive listing: **57 table-data entries**.
- Current-user ownership, directory **0700**, file **0600**, checksum and header verified again after the stop.

The archive was **actually restored**, with pg_restore exit-on-error, to a new owned database on the already verified disposable instance. Owners and ACLs were not omitted. No restore targeted the original cluster. All original application fingerprints and all thirteen full history records matched after restore. The restored schema's constraints/triggers/indexes were validated/enabled/valid in the captured snapshots.

**The mandatory restored-catalog equivalence gate did not pass.** Successful pg_restore and row/history matching do not establish full equivalence. Private archive paths, credentials and raw row data are withheld.

## Exact new CHECK discrepancy — unresolved, no normalization added

Every captured catalog section except constraints matched. There were six raw CHECK-definition differences. Five are the existing exact reviewed equivalents for Notification email/in-app states, OutboxEvent status, StoredFile allowlist and TaskCommentReport status. Applying only those approved rules leaves precisely one unmatched definition:

`PrivacyReviewRequest.privacy_review_kind`

Original catalog definition:

```sql
CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying, 'DEACTIVATION_REVIEW'::character varying, 'EXPORT_REVIEW'::character varying]::text[]))
```

Restored catalog definition:

```sql
CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying::text, 'DEACTIVATION_REVIEW'::character varying::text, 'EXPORT_REVIEW'::character varying::text]))
```

Observed matching metadata: CHECK type `c`, validated **true**, deferrable **false**, initially deferred **false**. The `kind` column is `character varying(32)` NOT NULL, no default, default collation and unchanged column ACL/comment/storage metadata.

These observations do **not** establish semantic equivalence. No expression-tree/operator/cast/three-valued-behavior review or write-matrix proof has been performed for this sixth constraint in this operation. The comparator remains unchanged at five exceptions. No SQL constraint was edited, dropped, disabled or replaced. The difference was not silently generalized from the earlier array-cast reviews.

The approved control flow stopped immediately at this gate. No restored upgrade or independent reference deployment followed it.

## Stop verification and actual outcomes

After the stop, read-only reidentification and complete source snapshots again matched initial identity/catalog/data/history exactly. The fresh backup checksum/custody passed. Only this operation's labelled disposable container was cleanly stopped after verifying its sole owned-volume mount. The container, new volume, restored database and all logs are retained for review. Both older stopped containers/volumes, every prior archive/copy and the running original recovery service remain preserved.

| Required check                                                  | Actual outcome                                                                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focused unit/adapter cases                                      | **33 passed; zero failed/skipped**                                                                                                                            |
| Actual Docker observer and stable authenticated identity        | **PASS**, including intended permission-denial negative test                                                                                                  |
| Fresh source identity/catalog/data/history                      | **PASS**; thirteen applied versions unchanged                                                                                                                 |
| Fresh backup/header/listing/checksum/custody                    | **PASS**                                                                                                                                                      |
| Actual pg_restore and row/history comparison                    | **PASS**, but overall restored equivalence **BLOCKED**                                                                                                        |
| Full logical catalog equivalence                                | **FAILED**: one new unapproved CHECK rendering after the five existing rules                                                                                  |
| Restored upgrade / independent reference / counter write probes | **Not executed**                                                                                                                                              |
| Disposable schema-fourteen full application startup             | **Not executed**                                                                                                                                              |
| Configured migration-fourteen deployment                        | **Not executed**; thirteen remain applied                                                                                                                     |
| Post-fourteen status/drift/no-op/adapter/schema admission       | **Not executed**                                                                                                                                              |
| Full unrestricted `npm run test:all`                            | **Not run after mandatory stop**; prior accepted 623/623 is historical only. Readiness tests now contain 33 cases, but no new complete-suite total is claimed |
| Prisma validation/generation/build/typecheck/OpenAPI/socket     | **Not rerun** after stop; no new runtime success claimed                                                                                                      |
| Dependency audits                                               | **Not rerun**; historical nine moderate development-tooling findings / earlier ten-entry evidence retained, no dependency or lockfile changes                 |

This authorized run had no failed focused or live readiness attempt. Six pending startup observations were expected. Its one mandatory failure was restored-catalog comparison; every downstream deployment/regression stage remains incomplete. Previous stopped attempts are separately preserved, not counted as new successful runs.

## Remaining review and release boundary

A separately authorized exact equivalence review is needed for `PrivacyReviewRequest.privacy_review_kind`: actual catalog expression trees, types/casts/operators/collations and NULL/CHECK semantics, independent PostgreSQL behavioral/write tests, and negative regression cases for any proposed sixth exact comparator rule. Do not add it based on appearance or automatically retry this failed gate. After review, fresh identity/client/schema/data/history/backup verification and all actual restoration/rehearsal/conditional deployment/regression gates remain required.

The original development role remains privileged; logical restore/counter checks do not prove production runtime-role separation or exhaustive physical integrity. Legal/purpose/notice/retention/hold, privacy/security approvals, secrets/KMS, backup/WAL/provider-copy custody/disposition/suppression/recovery, providers, monitoring/proxy/capacity and consumer E2E remain open. Historical clock/retry uncertainty remains. Compatibility reads stay false; no real intake or provider activation occurred.

The owner's approved **R-01 product direction is preserved for its next relevant lifecycle milestone**; no deactivation restriction execution is introduced here. No A.2-02, closure/reactivation/deactivation/dissolution, proof/receipt, generation advancement, new revocation, frontend, rebranding or production work began.

## Final static verification

Changed observer/test ESLint, repository `npm run format:check` and `git diff --check` passed. All **67** local links in this report and the updated register resolve. All **35** operation-protected source/config/schema/migration/historical-evidence checksums match the fresh capture, including both previous stopped reports, the five-rule comparator and all migration SQL. These checks do not clear the failed restored-catalog gate. No complete-suite, schema-fourteen deployment or production success is claimed.
