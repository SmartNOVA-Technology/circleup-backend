# CU-BE-OWNERSHIP-DECLINE-001 completion evidence

2026-11-08. Bounded recipient DECLINED implementation; development/disposable testing only. **Configured-local deployment and all account/workspace lifecycle execution remain unauthorized.** [HTTP/transition/permission contract](ownership-decline.md), [current decision register](../privacy/CU-BE-014-DECISION-REGISTER.md), [R-01 contract version 2](../privacy/CU-BE-014A.2-R01-PREP-CONTRACT.md), [exit gates](../governance/BACKEND-EXIT-GATES.md).

## Baseline and scope

Before edits, file hashes matched the accepted R-01 final tree and **743/743, zero failed/skipped** report. Original fourteen SQL hashes matched the accepted deployment record; repository counts were **56 models / 517 scalar-enum fields / 160 REST registrations**. Configured database's last accepted fourteen-migration cluster **7700377417857826854** is historical provenance, not a live verification claim. No configured database connection, fixture, migration, seed, restore, db push or reset occurs in this ticket. Original recovery service, external volume, networking, credentials and backup evidence are untouched.

Synthetic work uses a new operation-labelled PostgreSQL 17.7 container and sole new volume, exact pinned digest, random loopback port and uniquely named disposable databases. Permanent-server/process/identity readiness is verified before testing. The original volume is never mounted. Validation uses temporary process-scoped idle-sleep inhibition, not persistent power/clock changes or wider test deadlines. Existing sleep/timing evidence remains preserved.

## Implementation

One new recipient action uses existing customer auth/rate limit, WorkspaceAccess actor/session admission, shared-workspace locks and eligibility. It rechecks session family, designated recipient, ACTIVE scope, state/expiry and current owner pointer. Database readiness fails closed with 503 when the approved enum/history/delete guards are missing. No new management bypass or identity merge exists.

**Endpoint:** `POST /api/v1/workspaces/{workspaceId}/ownership-transfers/{transferId}/decline`, strict `{}`, returns 200 TransferResponse with DECLINED and acceptedAt=null. Natural per-transfer/recipient idempotency rechecks live authorization and returns existing DECLINED without writes/events. Detailed 400/401/403/404/409/429/503 and permission/transition matrices are in the linked contract. No decline reason or new public list/history route is introduced. Only this new registration is added: **159 business + 2 liveness = 161**.

The original initiate/accept/cancel mutation methods remain unchanged. Expired PENDING cannot decline: the existing EXPIRED resolution is audited and conflicts; a final server-clock guard also rejects a boundary-crossing write. SQL structural rules and application actor authorization are distinct. Existing workspace archive/delete/departure cancellation touches PENDING only and cannot rewrite DECLINED. A future independently valid request is allowed, with no automatic replacement.

A winning decline transaction records exactly one audit, outbox event and current-owner in-app notification. Event kind OWNERSHIP_TRANSFER_DECLINED is explicitly allowlisted, AUTHORIZATION category / existing WORKSPACE_NOTICE template. The audit actor is the recipient, entity is the transfer, from/to are PENDING/DECLINED, metadata is empty. Existing ID-only payload conventions apply. Durable fanout/dedupe is tested; no external send/provider activation is performed. Exact replays do not duplicate events; injected failure after audit/outbox/notification creation rolls all of them and the transfer state back.

R-01 internal version 2 recognizes DECLINED as terminal/completed=false. Current ownership dependencies remain until a separate real accepted transfer changes them. Own-transfer reads remain subject-scoped; assessments stay read-only and never authorize deactivation. Future “Sarah declined your ownership-transfer request.” uses only an already-authorized display name with neutral fallback, never new PII in events. No frontend implementation occurs.

## Migration and integrity

Migration: **20261108000100_ownership_transfer_decline**.

SHA-256: `f656e3794c8452a83a39fd38a7bdd4d6e578f810420cb4aa6b21e7ef2d8efe75`.

Source count becomes **15 migrations; 56 models / 517 scalar-enum fields remain unchanged**. TransferStatus gains one value; no fields, tables or historical row backfill. acceptedAt cannot denote refusal; existing AuditEvent.createdAt is the audit transaction timestamp, not a new wall-clock commit field or fabricated decline timestamp. No dedicated timestamp is required or added.

The reviewed migration appends DECLINED, preserves the original identity/expiry/terminal-history function checks and adds only decline-specific context/eligibility/server-clock checks plus a DECLINED-only DELETE trigger. Original FK/CHECK/index/one-OWNER guards remain intact; historical statuses and physical-delete semantics for older statuses are not silently redefined. Old processes reject unknown/terminal decline rather than accepting it; old notification workers lack the new allowlist and must be replaced before delivery activation. Deployment sequencing and least-privilege runtime roles remain release gates.

Actual fourteen-to-fifteen rehearsal seeds explicitly synthetic four-status records, snapshots all original data/history and catalog, deploys unchanged fifteen, and requires exact preservation of original rows, fourteen migration rows/checksums, columns, constraints, indexes, privileges and existing trigger identities. The one changed SQL function must match the reviewed migration body. Independent empty fifteen-migration reference compares the complete supported/SQL-only catalog, status, empty supported drift and repeated deployment. Internal RI trigger names contain database-local generated IDs: only cross-database reference comparison uses owning constraint, handler, trigger type, arguments, deferral/enabled state, qualifier and referenced-table metadata instead. Same-database upgrade comparison retains raw names/definitions exactly. User triggers remain exact in both comparisons. **No restore-comparator exception or generic cast normalization is changed.** Prisma-supported drift alone is not evidence of SQL-only guard integrity.

## Executed results

Final exact unrestricted `npm run test:all`: **794/794 passed, zero failed/skipped**, all eighteen summary groups (**270 unit + 524 PostgreSQL cases**). All **743 baseline cases** remain, with **51 new cases (10 unit + 41 PostgreSQL/HTTP)**. The final focused run passed **10+41**, zero failed/skipped. Existing chat/DM, files, plans/tasks, timestamp, moderation, privacy and compatibility suites all executed; none were selectively excluded.

| Executed validation                                           | Actual outcome                                                                                                                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:all` unrestricted                               | **794/794**, zero failed/skipped                                                                                                                                          |
| Focused decline units / PostgreSQL / HTTP                     | **10/10 + 41/41**, zero failed/skipped                                                                                                                                    |
| Fourteen-to-fifteen upgrade and independent fresh reference   | PASS; all old rows/history/checksums preserved; reviewed new function and one added trigger verified                                                                      |
| Disposable deploy/status/supported drift/repeat deploy        | PASS through all fifteen; empty supported drift and no pending migrations on repeat                                                                                       |
| SQL-only guards/catalog                                       | **56 tables, 314 constraints, 715 total triggers, 184 indexes, 67 functions**; original catalog unchanged except reviewed function/new decline-delete trigger/enum append |
| `npm run prisma:format`, `prisma:validate`, `prisma:generate` | PASS; Prisma **7.10.1**                                                                                                                                                   |
| `npm run typecheck`, `npm run build`                          | PASS                                                                                                                                                                      |
| `npm run lint`, `npm run format:check`                        | PASS; repeated after final documentation edits                                                                                                                            |
| `npm run openapi:generate`, `openapi:validate`                | PASS; **159 business + 2 liveness registrations**                                                                                                                         |
| `npm run socket:validate`                                     | PASS; all socket artifacts unchanged                                                                                                                                      |
| `git diff --check`                                            | PASS, including final tree                                                                                                                                                |
| Normal / production-only dependency audit                     | **9 moderate dev-tooling entries / 0 production findings**; no updates                                                                                                    |
| Configured target migration/status/drift                      | **Not executed**; no configured database connection or deployment authorized                                                                                              |

Real accept/decline and cancel/decline races commit exactly one permitted terminal decision. Workspace archive/delete and membership departure either win first and refuse/cancel the pending request, or follow an already committed decline without rewriting its history. Recipient status changes serialize against the actor lock. A new pending request never contaminates the old declined request; concurrent exact declines produce one event/notice. The explicit expiry-boundary test waits using the actual database deadline while the action is paused before its workspace decision, without backdating immutable evidence, changing clocks or disabling guards. Raw invalid writes reject synthetic DECLINED inserts, stale/expired and ineligible transitions, terminal rewrites/deletion, evidence mutation and extra owners. Rollback after persisted audit/outbox/notification creation leaves PENDING and no decline effects.

Final hash proofs show the original initiate/accept/cancel methods **and original preparation helper bodies in OwnershipService are byte-identical** after removing only the newly added decline method/imports. The complete Prisma schema reconstructs its old hash by removing only DECLINED from TransferStatus. Original fourteen SQL files, configured environment, dependencies/lockfile, database adapter/configuration, locked rules and restore comparator retain their captured hashes. Actual pure configuration validation confirms compatibility reads, privacy intake and file storage remain disabled.

After successful validation, operation labels and sole owned mount were verified before removing only this operation's disposable container/volume. All failed evidence remains private outside Git; earlier recovery artifacts/resources were not touched. Temporary idle-sleep assertions end with their validation processes; no persistent environment/power/clock change was made.

## Preserved unsuccessful attempts

All failed logs and failure records are retained privately; per-command status files represent the latest attempt. No test deadlines, guards or assertions were weakened.

- First focused invocation: **9 unit passed**; PostgreSQL fixture setup stopped before integration tests with 42P08 (one parameter inferred as both text and TransferStatus). The synthetic seed now casts explicitly.
- Next two focused invocations stopped before integration tests on fresh-reference RI trigger names containing distinct database-local IDs. The first same-database upgrade preserved all original catalog/data. A leftover raw-name comparison was then removed from the independent reference path only; full logical trigger metadata comparison replaced it. Same-database checks and the existing restore comparator remain strict.
- First HTTP invocation: **10 unit passed; 15 PostgreSQL passed / 23 failed**. New-route observations encountered the not-yet-regenerated contract; one unverified fixture attempted an invalid ACTIVE/unverified row and was correctly rejected. Approved contract generation and a valid PENDING_VERIFICATION fixture fixed these prerequisites.
- Next invocation: **10 unit passed; 40 PostgreSQL passed / 1 failed**. The test attempted to read a generation field through the intentionally default-omitted Prisma projection, yielding undefined. It now explicitly selects the internal counter; the application omission remains intact.
- Subsequent focused invocation: **10 unit + 41 PostgreSQL passed**, zero failed/skipped, including expiry-boundary, native invalid writes, all specified race classes, idempotency, notification fanout and full rollback. No application permission/SQL rule was relaxed to obtain this result.

## Contract and baseline preservation

Public contract verification: **19/26 artifacts are byte-unchanged**, including every unrelated domain and all Socket.IO catalogs. The seven changed artifacts are workspaces.openapi.json, implemented-routes.json and the five unified compatibility aliases (v0.9.0 through v0.13.0). Removing only the new decline operation, DECLINED from TransferResponse, and the corresponding operation-count/description updates reconstructs each original artifact **byte-for-byte against its captured SHA-256**. No other operation/schema/security/error contract changed. Generated REST inventory reports **159 business + 2 liveness**. Internal R-01 version 2 is not a public API.

The older 743 tests are retained; expectations are updated only for the explicitly approved new endpoint/status and migration/route counts. The former “no decline route” case now proves approved decline never completes ownership; its unknown-state negative unit case still rejects an unapproved future status. Historical foundation rehearsal verifies thirteen-to-fourteen before the latest migration; timestamp/foundation latest-deployment assertions include fifteen and preserve checksum checks. None are removed/skipped or given wider deadlines.

## Fresh dependency security results

`npm audit --json`: **9 moderate, 0 low/high/critical** findings; `npm audit --omit=dev --json`: **0 findings**. These are development tooling and its transitive dependencies, not nine independent application vulnerabilities. The root advisory is minimatch glob amplification denial-of-service; crafted inputs to developer/CI lint or glob processing remain a review risk. Production-only zero is scoped to the audit and is not a security certification.

Affected entries: **@eslint/config-array, @typescript-eslint/eslint-plugin, @typescript-eslint/parser, @typescript-eslint/type-utils, @typescript-eslint/typescript-estree, @typescript-eslint/utils, eslint, minimatch, typescript-eslint**. Audit reports generic fix availability for config-array/eslint-plugin/type-utils; for other paths it proposes eslint **9.39.5** and/or typescript-eslint **8.36.0**, flagged as semver-major changes by the audit. These are lower than current pins (10.13.0 / 8.72.0), so they are not silently applied or treated as verified safe fixes. A separate dependency review must evaluate compatible patched resolution and rerun tooling/regression; fixAvailable alone does not establish feasibility under current pins. Dependencies and lockfile remain unchanged. Historical ten-entry and later nine-entry evidence is preserved rather than relabelled.

## Remaining gates and recommendation

Configured-local migration fifteen needs separate fresh inspection, private backup, actual restore/rehearsal and explicit controlled-deployment authorization. Code readiness must not be confused with that authorization. No migration is applied to the configured target by this operation.

R-01 optional transfer-or-retain approval is unchanged. R-02–R-04 and unapproved proof/security/staff/capacity/PII/legal/notice/retention/hold/backup/provider/production decisions remain open. No deactivation/reactivation/closure/dissolution/PERSONAL retirement, proofs/grants/receipts, counter advancement, session revocation, automatic promotion/transfer, frontend or provider activation is implemented. Historical sleep/skew and precise scan-state causality remain operational uncertainties, not suppressed by this ticket. No dependency change is used to hide findings.

**Ready for code/development acceptance review** for this bounded transfer enhancement, with the recorded development-tooling and operational/lifecycle gates open. Migration fifteen is prepared and disposable-tested, **not deployed to the configured database**. Do not automatically proceed to controlled deployment, A.2-02 or another milestone.

## Exact reviewable changed files

Reviewable repository files relative to the captured starting tree; generated client/build outputs and ignored private operation tooling are excluded.

- `docs/contracts/circleup-api-v0.10.0.json`
- `docs/contracts/circleup-api-v0.11.0.json`
- `docs/contracts/circleup-api-v0.12.0.json`
- `docs/contracts/circleup-api-v0.13.0.json`
- `docs/contracts/circleup-api-v0.9.0.json`
- `docs/contracts/implemented-routes.json`
- `docs/contracts/workspaces.openapi.json`
- `docs/database/integrity.md`
- `docs/governance/BACKEND-EXIT-GATES.md`
- `docs/privacy/CU-BE-014-DECISION-REGISTER.md`
- `docs/privacy/CU-BE-014A.2-R01-PREP-CONTRACT.md`
- `docs/readiness/api-operation-inventory.md`
- `docs/workspaces/behavior.md`
- `docs/workspaces/cu-be-ownership-decline-001-completion.md`
- `docs/workspaces/migration.md`
- `docs/workspaces/ownership-decline.md`
- `prisma/migrations/20261108000100_ownership_transfer_decline/migration.sql`
- `prisma/schema.prisma`
- `scripts/contracts/generate.mjs`
- `scripts/contracts/routes.mjs`
- `scripts/database/ownership-decline-upgrade.mjs`
- `scripts/database/run-all-tests.mjs`
- `scripts/database/run-domain-tests.mjs`
- `src/modules/notifications/policy.ts`
- `src/modules/workspaces/dto.ts`
- `src/modules/workspaces/ownership-preparation.ts`
- `src/modules/workspaces/ownership.service.ts`
- `src/modules/workspaces/workspaces.controller.ts`
- `test/contracts.test.js`
- `test/files.e2e.test.js`
- `test/lifecycle.e2e.test.js`
- `test/moderation.e2e.test.js`
- `test/ownership-decline.e2e.test.js`
- `test/ownership-decline.unit.test.js`
- `test/ownership-preparation.e2e.test.js`
- `test/ownership-preparation.unit.test.js`
- `test/privacy-review.e2e.test.js`
- `test/timestamps.e2e.test.js`
