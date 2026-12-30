# CU-BE-012 completion — 2026-10-25

Implemented for local review under approved v3.6, preserving prior workspace, chat, DM, task, authentication, staff/customer and privacy rules. External file storage/scanning remain disabled. This report does not approve production activation or begin CU-BE-013.

## Deliverables

- Private S3-compatible adapter and trusted TLS clamd transport interface, bounded authenticated uploads/downloads, opaque immutable object versions, SHA-256/type verification, durable quarantined scan jobs/leases/retries and fail-closed outcomes. Test adapters are explicit simulations, never production AV.
- Fixed 10 first-contact DM requests per rolling hour, shared atomically across nodes, 25,000,000 bytes/file, 500,000,000 bytes/free owner, five active files/message, independent configured task count, quota reservations/reconciliation and retained soft deletion.
- Authorized chat/DM create/edit/replies and binding, task supporting resources, minimal status/own quota, protected streaming, delete/restore, audit/outbox and existing secure realtime invalidations. No file search, broad staff browser, direct signed capability, file purge, calling or frontend was added.
- Additive migration `20261025000600_secure_files`; 50 models and ten migrations. Existing nine migration SHA-256 checksums are unchanged. New restrictive DM participant and workspace/task FKs, clean-proof/state/byte/quota/lease guards, immutable/deferred binding receipts and five-file SQL guards preserve the earlier constraints. Prisma 7.10.1 config, driver adapter and generated-client imports are retained; file settings extend validated environment configuration with disabled defaults.
- Canonical OpenAPI v0.12.0: 135 business + two liveness operations, nine domain artifacts; 11 new file/resource operations. Existing paths and author/version/15-minute rules persist. Earlier artifact filenames remain documented generated aliases. REST/Socket DTOs accept file IDs and attachment-only messages; events never expose storage identity/original names/content.

Read [behavior/security](implementation.md), [migration/legacy review](migration.md), [operations/gates](operations.md), [traceability](traceability.md), generated [schema](../database/schema.md), [ERD](../database/erd.md), [field PII register](../database/pii-register.md), [file API](../contracts/files.openapi.json) and [exit-gate register](../governance/BACKEND-EXIT-GATES.md).

## Executed validation

**318 automated tests passed** in the sequential `npm run test:all`: all prior 254 cases plus 64 file cases, including an actual 25,000,000-byte streamed upload/scan/accounting check. PostgreSQL migration status, supported drift and repeated no-op deployment were checked on each disposable suite database. After final intent-replay and case-metadata authorization hardening, the affected file (64), workspace-chat (29) and DM (30) suites passed again.

| Suite                                | Passing cases |
| ------------------------------------ | ------------: |
| Existing unit + contract             |            38 |
| PostgreSQL adapter                   |             1 |
| Customer / management authentication |       19 / 18 |
| Workspaces / plans and tasks         |       22 / 28 |
| Assistance / notifications           |       24 / 20 |
| Workspace chat / private DM          |       29 / 30 |
| Core domain integrity                |            25 |
| New secure files                     |            64 |
| **Total**                            |       **318** |

| Check                                                                     | Actual outcome                                                                                                                                |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma format / validate / generate                                       | PASS with installed 7.10.1 and 50 models                                                                                                      |
| Fresh disposable ten-migration deployment                                 | PASS; new application schemas only, no production/configured-target migration                                                                 |
| Disposable nine-to-ten upgrade                                            | PASS; legacy chat/task attachment metadata preserved with NULL managed file proof; no invented scan/consent/quota backfill                    |
| Disposable migrate status / supported drift / repeat deploy               | PASS: up to date / no difference / no pending migrations                                                                                      |
| SQL-only integrity and PostgreSQL driver adapter                          | PASS in actual PostgreSQL suites, including invalid writes, quotas, scoped FKs, five-file/content/receipt restrictions and migration fixtures |
| Build / TypeScript typecheck                                              | PASS                                                                                                                                          |
| ESLint                                                                    | PASS                                                                                                                                          |
| OpenAPI generation / validation / actual route inventory / artifact drift | PASS, including binary response verification and optional attachment UUID contracts                                                           |
| Socket catalog and actual Socket.IO flows                                 | PASS; existing shared connection, consent/history/block guards and safe projections retained                                                  |
| Dependency audit                                                          | PASS: zero reported vulnerabilities; no live AV efficacy claim                                                                                |
| Formatting / Git whitespace                                               | PASS: Prettier, git diff --check and 22 new-file whitespace checks                                                                            |
| Configured local migration status                                         | EXPECTED PENDING: nine and ten; read-only check confirms eight applied and StoredFile absent; no deploy/reset/restore performed               |

Two existing test expectations/timings are explicitly accounted for: the old missing-DM-budget 503 expectation is superseded by the approved v3.6 default of ten, with different values rejected; the existing staff-role test retains every assertion and uses 15 seconds for three complete Argon2/MFA onboarding flows after the original five-second deadline timed out twice. Authentication algorithms and parameters were not weakened. A new streamed-download regression found and verified the fix for a drain-listener race across transaction commit.

## Database and operational boundary

Only operation-owned disposable databases were created/deployed/dropped for tests. The configured local target was inspected with read-only queries and `prisma migrate status`; it remains on eight. Migrations nine/ten need a separately authorized identification, data inspection, fresh private backup, restored rehearsal and controlled deployment before using DMs/files there. No configured database reset, restore, migration, guard disabling or production infrastructure change occurred. No private backup path or operational secret is published.

Legacy attachment metadata is retained but not treated as trusted clean file proof by new APIs. A real old-object inventory/provenance/ownership/quota import is required before activation with legacy storage. Retained, failed, ambiguous and soft-deleted uploads stay charged; only an unused reservation difference or a proven absent never-started expired slot can be released once. No automatic physical purge, account erasure completion or retention window is inferred.

## Remaining blockers and security risks

**Release blockers:** approved storage/scanner vendor/region/DPA; private versioned bucket/IAM/TLS/SSE/network controls and credential custody; live engine/signature freshness and clean/malware/timeout/error E2E; OS/container parser and worker resource isolation/supervision/alerts; deployed ingress/proxy/rate/load/failover/clock checks; production migration, runtime/worker privilege separation, backup restoration and secret rotation. Controlled verdicts and mocked S3 commands do not close these gates. Parser heap/time/type limits reduce risk without proving universal detection or native-memory sandboxing.

**Open policy/operations:** filename presentation, intent expiry and scan/transport/rate settings, independent task count, premium/organization accounting/billing, failed-object disposal/refunds, retention/purge/DSAR/erasure/holds/evidence/appeals/backup disposal, DM repeat/reopen/exceptional-report and notification category/provider acceptance. Previously open mail, management recovery and privacy gates remain open. Already delivered/queued bytes cannot be recalled; streams reauthorize each bounded write and issue no persistent URL capability.

Recommendation: review CU-BE-012 and its explicit activation/migration gates before authorizing another ticket or real-data file use. No CU-BE-013, calling or frontend work has begun.
