# Migration fourteen — exact privacy CHECK equivalence and controlled deployment

2026-11-07, America/Los_Angeles. The owner's “Privacy Review CHECK Equivalence and Conditional Deployment” authorization permits an independent semantic review, a sixth exact comparator rule only after proof, fresh controlled local gates and conditional migration fourteen. **Migration `20261107000100_lifecycle_compatibility_foundation` has been applied and immediately verified on the original LOCAL DEVELOPMENT cluster. Final unrestricted regression and tooling validation passed as recorded below.** No production or lifecycle activation is approved.

The three historical stops remain unchanged: [startup readiness race](local-migration-14-preflight.md), [cross-UID observer failure](local-migration-14-continuation.md), and [unapproved privacy CHECK rendering](local-migration-14-observer-review.md). Their private caches, stopped containers/volumes and three migration-fourteen archives were retained and custody-verified. [Migration thirteen](local-migration-13-resumed.md), [migration-twelve equivalence precedent](migration-12-equivalence-review.md), [accepted foundation report](../privacy/cu-be-014a201-completion.md), [contract](../privacy/CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md) remain separate evidence.

## Exact sixth CHECK review

Identity: `public."PrivacyReviewRequest".privacy_review_kind`. Actual original and independently restored catalogs were inspected in read-only transactions before the comparator was changed.

Original:

```sql
CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying, 'DEACTIVATION_REVIEW'::character varying, 'EXPORT_REVIEW'::character varying]::text[]))
```

Restored:

```sql
CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying::text, 'DEACTIVATION_REVIEW'::character varying::text, 'EXPORT_REVIEW'::character varying::text]))
```

Actual PostgreSQL 17.7 catalog and expression-tree findings:

- `kind` is **character varying(32), NOT NULL**, typmod **36**. Both constraints are CHECKs, validated, nondeferrable and initially immediate. Table/column binding is unchanged.
- Both resolve equality to **OID 98**, text/text, invoking **texteq OID 67**, strict and immutable. The complete scalar-array expression, use-OR behavior and left-side variable binding match outside the reviewed array conversion.
- Column and input expression collation are both **OID 100, default, deterministic**, with matching database locale and restored/source collation metadata. No explicit collation substitution was accepted.
- The registered varchar→text cast is **implicit (`i`) and binary (`b`)**, with **castfunc 0**. No transformation or trimming function is invoked. Built-in scalar/array types are varchar **1043**, varchar[] **1015**, text **25**, text[] **1009**.
- The source constructs varchar[] and uses an ArrayCoerceExpr whose element operation is a binary RelabelType into text[]. The restoration instead binary-relabels the same three varchar constants before constructing text[]. The three encoded constants are byte-identical and retain their order.
- Substituting only that independently inspected array subtree, and accounting only for PostgreSQL's explicit/implicit relabel **display marker**, makes the entire stored tree identical. No other Boolean, operator, type, typmod, function, variable or collation difference is ignored.

Raw pg_get_constraintdef, pg_get_expr, pg_node_tree, resolved operators/casts/types and collation evidence are privately retained. This is proof for these two exact definitions and schema types, not permission for general array-cast normalization.

## Independent executable proof

A newly owned PostgreSQL 17.7 instance passed the unchanged corrected observer and actual Docker verification first. Seven startup observations yielded five pending and two permanent candidates, followed by stable independently authenticated connections. Root permission denial was intentionally reproduced and could not be masked by a successful PID read; the 999:999 observer succeeded. No Linux privilege/security setting changed.

For semantic review only, a verified prior archive was actually restored to a distinct owned equivalence database. This did not substitute for the later fresh deployment backup/restore. Source data/history and all catalog sections outside the six known definition renderings matched; there was no additional unexplained difference. All behavior probes used temporary tables and a rolled-back transaction. The real protected PrivacyReviewRequest constraint was never edited, dropped, disabled or recreated.

[Reproducible verifier](../../scripts/database/verify-privacy-kind-equivalence.mjs) results:

| Evidence                                   | Actual outcome                                                                                                                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Distinct inputs                            | **489**, including all allowed values, individual/mixed/lowercase variants, padding/control/Unicode whitespace, empty/unknown/prefix/suffix values, confusables and 31/32/33-character multibyte boundaries |
| Three-valued expression results            | Both **3 TRUE / 485 FALSE / 1 NULL**; zero discrepancies                                                                                                                                                    |
| Nullable varchar(32) CHECK copies          | Both **4 accepted / 482 CHECK rejected / 3 length rejected**                                                                                                                                                |
| Matching NOT NULL varchar(32) CHECK copies | Both **3 accepted / 482 CHECK rejected / 3 length rejected / 1 NOT NULL rejected**                                                                                                                          |
| Array edges                                | **36** matching results and dimensions: NULL/empty arrays, NULL elements, mixed arrays, lower bound zero and multidimensional arrays                                                                        |
| Embedded NUL                               | **4 encoding rejections (22021)** across the four temporary tables, not classified as FALSE                                                                                                                 |
| Structural/behavior discrepancies          | **Zero**                                                                                                                                                                                                    |

NULL is not FALSE: the nullable CHECK accepts its UNKNOWN result, while the separate existing NOT NULL requirement rejects NULL. Length/encoding restrictions are separately tested; overlength trailing-space assignment follows PostgreSQL's actual varchar behavior, without assuming all overlength values fail identically.

## Sixth exact comparator and permanent negative tests

Only after structural/operator/cast/collation and behavioral proof passed was [catalog-comparison.mjs](../../scripts/database/catalog-comparison.mjs) extended. It recognizes exactly the two definitions above for the exact PrivacyReviewRequest/table and privacy_review_kind/name, with the verified CHECK/validation/deferral metadata. It preserves every other row property. The complete catalog still separately compares column types/collations, ACLs, functions, indexes, triggers and all other supported metadata.

The previous five rule bodies, prior exported definitions and existing regression cases were verified **byte-unchanged**. No generic normalization, case folding, alternate SQL formatting, new catalog omission or database constraint modification was introduced.

**106 focused cases passed, zero failed/skipped:** **73 comparator cases** (44 retained plus 29 new) and **33 unchanged readiness-observer cases**. New permanent negatives reject altered/extra allowed values, case changes, operators/ANY/ALL, Boolean bypasses, NULL handling, bounded varchar/char/direct-text/input casts, expression/constant collations, unreviewed formatting, wrong table/name/case, constraint type/validation/deferral and altered/extra metadata. Unvalidated metadata is rejected even if both definitions carry it. Unrelated constraints remain unnormalized.

## Fresh source preflight and backup

After proof and comparator regression, the entire source preflight was repeated rather than relying on the semantic-review snapshots.

| Item                    | Fresh verified result                                                                                                                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment/target      | NODE_ENV **development**, configured localhost:5432 database/role **circleup**                                                                                                                                                               |
| Cluster                 | **7700377417857826854**, not in recovery; matched through host TCP and container-local snapshots                                                                                                                                             |
| Version/image           | **17.7 (Debian 17.7-3.pgdg12+1)**; exact approved `postgres@sha256:86e0b703649d7a792bd9243ee28afc9d8f7c6b2b5638077c9d6882d4d472bbfd` and recorded image ID                                                                                   |
| Original infrastructure | Accepted desktop-linux local Unix-socket context/daemon, exact recovery container ID/Config/HostConfig/image/mounts; original external **circleup-backend_postgres_data**, same creation/labels/mountpoint and sole consumer                 |
| Exposure/activity       | Exactly **127.0.0.1:5432**; no competing target clients, matching backend/worker processes or unexpected Docker services                                                                                                                     |
| Data/history            | All **56** application-table fingerprints and all **thirteen complete history rows** equal accepted evidence; one AuthRateLimit row and no other application rows                                                                            |
| Catalog/guards          | Complete accepted catalog: **312 validated constraints**, **90 enabled user triggers**, **624 enabled internal FK triggers**, **184 valid/ready/live indexes**, **67 functions**, unchanged ownership/ACL/role/type/locale/settings metadata |
| Migration files         | Original thirteen SQL hashes unchanged; fourteen is the only pending version, exact approved checksum                                                                                                                                        |
| Activation              | Compatibility reads **false**, privacy intake and storage/scanner/email/bootstrap providers disabled; gateways unconfigured; no environment configuration change                                                                             |

Fresh private custom-format deployment backup:

- **334,591 bytes**, PGDMP header and complete listing verified.
- **57 table-data entries**: 56 application tables and migration history.
- SHA-256 **`cfda66b1163e517c8fe82b264db0eaca8f32d153394cb0612a2d501ffd6e08a8`**.
- Current-user ownership; directory **0700**, file **0600**; checksum/custody reverified before deployment.

The archive was **actually restored** with ownership and ACLs retained into a new owned database on the verified disposable instance. All original application fingerprints, complete thirteen-row history and the entire captured logical catalog matched, using exactly the **six independently approved** definition pairs. Raw differences were confined to constraints; no seventh exception, new omission or unexplained difference was accepted. Source snapshots remained unchanged throughout. No restoration targeted the configured database. Private locations, credentials and row data are withheld.

## Independent rehearsals and conditional deployment

Unchanged migration-fourteen SHA-256:

`b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b`

The successfully restored database was upgraded with Prisma Migrate Deploy. A separate empty reference database independently received all fourteen versioned migrations. Their complete captured schemas match under the six exact rules. Original-column row fingerprints, original thirteen history records, SQL guards/functions/indexes/enums/ownership/privileges were preserved.

Exact delta only:

- User.lifecycleVersion **integer NOT NULL DEFAULT 0**.
- User.authorizationGeneration **bigint NOT NULL DEFAULT 0**.
- Workspace.authorizationGeneration **bigint NOT NULL DEFAULT 0**.
- Validated, nondeferrable **a201_user_foundation_zero** and **a201_workspace_foundation_zero**, enforcing stored zero.

No new model, enum, FK, trigger, function, index, grant, backfill or old timestamp/default change occurred. Three native zero defaults and **nine rejected counter updates** (positive/negative/NULL for all three fields) passed on the disposable reference, as did Prisma Int/BigInt zero compatibility. No guard was disabled. A reachable disposable schema-thirteen database was positively identified and refused by new-backend admission with reads false; full Nest application initialization passed on disposable schema fourteen without a listener/provider/intake activation.

Both rehearsals passed migration status, empty supported drift, repeated deployment no-op and read-only Prisma 7.10.1 adapter checks. Only afterward were original identity, clients, data/catalog/history, source SQL and fresh backup reverified immediately before deployment.

**Only migration fourteen was then applied on the configured local target using Prisma Migrate Deploy.** No db push, reset, seed, fixture or restore-over-target occurred.

## Immediate post-deployment verification

- **14/14 complete checksum-matched migrations**. Original thirteen full history rows/fingerprints preserved.
- All original application records and old-column fingerprints preserved. No customer/workspace/session/privacy request created or changed; PrivacyReviewRequest remains empty.
- Exact three-column/two-CHECK delta. **314 validated constraints**, original **90 enabled user / 624 enabled internal triggers**, **184 valid/ready/live indexes**, **67 functions**, **56 application tables** (57 including history); **56 Prisma models / 517 scalar or enum fields**.
- Configured catalog matches independently rehearsed schema. All existing functions, guards, types/enums, comments, ownership/privileges and column definitions retained.
- Migration status current, supported drift empty and immediate repeat deploy a no-op.
- Read-only Prisma adapter and DatabaseService schema admission pass with compatibility reads **false**. No full HTTP app or worker was started on the configured target.

## Regression, audit and final closure

**Final unrestricted command: npm run test:all — 685/685 passed, zero failed, zero skipped.** All original 623 application/foundation cases, 33 observer cases and 29 new comparator cases executed. The earlier incomplete invocation is separate evidence, not included in this pass.

| Check                                                            | Final actual result                                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Prisma format / validate / generate                              | PASS; pinned Prisma **7.10.1**                                                                                           |
| Application build / TypeScript typecheck                         | PASS                                                                                                                     |
| ESLint / repository formatting / Git whitespace                  | PASS                                                                                                                     |
| OpenAPI generation / validation / actual Express inventory       | PASS; **158 business + 2 liveness registrations**                                                                        |
| Socket.IO contract validation                                    | PASS                                                                                                                     |
| Public REST/socket artifact checksums                            | **26/26 byte-unchanged** after generation                                                                                |
| Migration status / supported drift / immediate repeat deployment | PASS; fourteen current, empty drift, no pending migration                                                                |
| Final original read-only snapshot                                | PASS; original data, thirteen history rows, complete post-deployment catalog and flags preserved                         |
| Original configured/restored-upgrade constraint rows             | All old rows byte-identical after removing only the two new CHECKs; **no normalization needed** for upgrade preservation |
| Full audit / production-only audit                               | Nine moderate tooling package entries, no high/critical / zero production vulnerabilities; no package/lockfile changes   |

Final source verification reports **MIGRATION_14_COMPLETE**, original cluster **7700377417857826854**, fourteen complete checksum-matched versions, PrivacyReviewRequest empty and real intake disabled. Migration fourteen is complete for local development review; no production or future milestone authorization follows.

### Preserved incomplete invocation

The first exact unrestricted `npm run test:all` invocation returned a null exit status after the operation's unchanged 30-minute command bound; its wall-clock record spans approximately 34 minutes 50 seconds. Output reached Prisma generation during build, then stopped before any Vitest case started. **Zero test cases executed; this was not a passing or skipped-suite result.** No compiler diagnostic appeared. The original wrapper did not retain the termination signal/error metadata, so the exact interruption cause is not established. Do not infer an application compile defect, clock change or host-sleep cause.

The complete original log, start/stop record and log checksum are retained separately. An unchanged standalone build subsequently passed. The exact unrestricted command was reissued on disposable databases with the **same time limits, assertions and security guards**; no configured migration was retried after the incomplete regression invocation.

The first full dependency audit returned complete JSON with nine moderate entries but its wrapper did not complete cleanly. A read-only audit recheck captured normal **exit 1**, no signal/error and the same nine moderate development-tooling findings. Production-only audit completed **exit 0, zero findings**. This is an availability/invocation distinction, not permission to ignore audit errors. No dependency update, force override, downgrade or lockfile change occurred. Detailed tooling/package risks remain in the prior implementation report; historical ten-entry evidence remains unchanged.

## Release and custody boundaries

Original recovery service ID/configuration, external volume, authentication and loopback publication are preserved; no restart/replacement or Docker-wide cleanup occurred. All earlier recovery copies, three stopped migration-fourteen reports/resources and previous archives remain retained. Physical OIDs/transient statistics remain outside the pre-existing logical snapshot design; no new exclusion was added. Running-volume physical bytes are not claimed immutable and logical success is not exhaustive physical-integrity or cross-role recovery certification.

Production migration/rollback/backup recovery, least-privilege runtime/worker/migration roles, secret/KMS custody, privacy/legal purpose/notice/retention/hold/minimization, backup/WAL/provider-copy disposal/suppression, external providers, monitoring/proxy/capacity/consumer E2E and historical clock/retry uncertainty remain open. Development role privilege and nine moderate tooling findings are not production approval. Compatibility reads remain false and real-user intake/providers stay disabled.

Approved **R-01 product direction** is preserved for future lifecycle work, without execution here. No A.2-02, deactivation/reactivation/closure/dissolution, proof/receipt, generation advancement, additional revocation, staff power, frontend or rebranding work began. Stop after this operation; no next milestone is authorized by successful migration.

## Actual applied checksum inventory

| Migration                                         | Applied SHA-256                                                    | Status                   |
| ------------------------------------------------- | ------------------------------------------------------------------ | ------------------------ |
| 20261024000100_initial_domain                     | `eb9e3f098320fe755bddfe7e9b3534d51ff1d921471362b65a1dd419b31eedab` | Complete, source matched |
| 20261024000200_customer_auth_security             | `cc15025b5d7e93f248918bec3184d2bbdea5a2bf44db8945d9de3b9faa985b27` | Complete, source matched |
| 20261024000300_management_auth_mfa                | `d99b2148330bd83b55b53fc411490ce276cf294bcfce16a31cd98f17ef246412` | Complete, source matched |
| 20261024000400_workspace_lifecycle                | `77136af04d278d356048da16e28972cff56f4c52e7f78327253d4b68d325c5e9` | Complete, source matched |
| 20261025000100_task_completion                    | `d201b14ee2ce0f685fb3d579fe83d31451102d41719585c7e56c8d7a761f395a` | Complete, source matched |
| 20261025000200_assistance_processing              | `9d1d987832b8a355b00f69d14a34807319fa39cb048aeeb15d3d535686410fb7` | Complete, source matched |
| 20261025000300_notification_delivery              | `87dd60b0662683934759a0c5313706feedae03a6a3caa83cb479e6ae76703efc` | Complete, source matched |
| 20261025000400_workspace_chat                     | `b1d4d0048ec60ac56baad97182644928e80c863d510f526564295c950e9ac6e7` | Complete, source matched |
| 20261025000500_private_direct_messages            | `d05906c621870029f5ec8a36e3cc94f2ed7138b075befef0dd02e142c880e3e6` | Complete, source matched |
| 20261025000600_secure_files                       | `d69511505ec8a3765c879336e6487c7fb10df1d2e8ed79db80a05bd1d1ee0b7d` | Complete, source matched |
| 20261025000700_discussions_moderation             | `3a349a01aad7bc6092a4e2fa22bc682cf0d97c4805fae00750b6f057849a561e` | Complete, source matched |
| 20261026000100_comment_timestamp_default          | `c0c5b9648de3412abab81c84cb8da53c6a67d9e330e845bcb858017a3a1fa5fc` | Complete, source matched |
| 20261101000100_privacy_review_intake              | `e59d538cb1ae6f804c8a5aee9316855d4d2c08129d1065a20782ecc6965c8899` | Complete, source matched |
| 20261107000100_lifecycle_compatibility_foundation | `b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b` | Complete, source matched |

## Exact public change inventory

- `scripts/database/verify-privacy-kind-equivalence.mjs` — independent exact catalog/tree and executable behavior proof.
- `scripts/database/catalog-comparison.mjs` — only the sixth exact rule and its exported pair; previous five unchanged.
- `test/catalog-comparison.test.js` — twenty-nine new negative/positive regressions, retaining all existing cases.
- `docs/database/local-migration-14-completion.md` — this execution record.
- `docs/governance/BACKEND-EXIT-GATES.md` — current completion/remaining gates; historical entries unchanged.

Operation-local continuation, snapshot, readonly-adapter/startup/counter probes and audit/command-status instrumentation are preserved privately or in ignored tooling. They do not change application or migration behavior.

## Final resource closure

After successful regression/tooling and final source verification, ownership labels and the sole new-volume mount were rechecked. Only this operation's disposable container and volume were stopped/removed, disposing of its equivalence, rehearsal/reference and test databases. The original recovery service was then reidentified read-only and its complete final identity/catalog/data/history snapshot remained identical. All three earlier stopped containers/volumes, previous backups/recovery copies, fresh deployment archive and private failure/proof logs remain retained. No broad cleanup occurred. Compatibility reads and real intake/providers remain disabled. No subsequent milestone started.
