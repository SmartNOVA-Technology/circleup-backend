# CU-BE-012 — Implementation acceptance and release-gate checklist

## Business rule acceptance
- [ ] CU-DM-009: ten first-contact requests per rolling hour per sender; eleventh denied, existing DM conversation traffic unaffected; atomic/race tests.
- [ ] CU-FILE-001 private object storage; no direct public bucket access.
- [ ] CU-FILE-002 maximum 25 MB, verified JPEG/PNG/WebP/PDF/DOCX/XLSX/TXT only; invalid/polyglot/oversized rejected.
- [ ] CU-FILE-003 up to five attached objects per chat/DM message, atomic binding; task attachments separately scoped.
- [ ] CU-FILE-004 500 MB per free customer storage accounting, reservation/concurrency/reconciliation; no premature quota release.
- [ ] CU-FILE-005 queued trusted scan, quarantine and fail-closed READY gate.
- [ ] CU-FILE-006 scoped authorizations at download, reconnect, moderation and history epochs, DM blocks, workspace departure.
- [ ] CU-FILE-007 idempotent intent/finalize, verified object identity and no object key substitution.
- [ ] CU-FILE-008 soft delete/restoration integrity; no unsupported hard purge.
- [ ] CU-FILE-009 minimal PII/signed URL secrecy/audits.
- [ ] CU-FILE-010 provider-disabled modes and documented activation gates.

## Database and integration
- [ ] Existing 47 models and nine migration baseline inspected before changes.
- [ ] New migration generated only if necessary, additive/reviewed with SQL-only guards preserved.
- [ ] Clean and 9→new upgrade tested in disposable PostgreSQL with legacy fixtures.
- [ ] No configured application DB changed without separate inspection+backup+restore rehearsal.
- [ ] Real local PostgreSQL integration tests for races, size/type/scan/authorization/5-file/500-MiB/deletion, moderation/report and callback spoofing.
- [ ] Cross-repo API contract regenerated and route schema checks pass.
- [ ] All previous **254** tests remain passing (or accurately explain any changed expectations without hiding checks).
- [ ] Build, typecheck, lint, format, OpenAPI, diff/contract, audit and git whitespace checks executed and reported.
- [ ] No external provider/production claims without configured live evidence.

## Release gates to preserve
- [ ] Storage and scanner vendor review/credential custody; actual scanning E2E.
- [ ] Retention, physical purge, account erasure, report-evidence and legal-hold sign-off.
- [ ] Backup restore, migration and worker supervision/alerts/secret rotation.
- [ ] Existing credential email and ordinary email provider acceptance gates.
- [ ] Management MFA recovery, proxy/rate-limit, capacity and operational audits.
- [ ] DM reopen/repeat-consent, report-appeal/case-policy gaps, notification category defaults.
- [ ] Task comment support, unresolved product workflows and optional plan duplication decision.
- [ ] No frontend start until agreed backend exit-gate review.
