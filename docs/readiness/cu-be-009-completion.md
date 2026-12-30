> Subsequent authorized local-database operation: the pending configured-target migration finding below was resolved after inspection, verified backup and restored-copy rehearsal. See [operation record](../database/local-development-migration-2026-10-25.md). The original CU-BE-009 results are retained as historical evidence.

# CU-BE-009 completion report

Completed for review on 2026-10-25. **This is not final backend exit-gate approval.** Approved MVP chat, private DMs and file sharing remain unimplemented. CU-BE-010 has not started.

## Delivered

1. [Consolidated OpenAPI v0.9.0 candidate](../contracts/circleup-api-v0.9.0.json), preserving the six generated domain documents. Separate customer/staff schemes, strict DTO schemas, UUID path parameters, current-version conflicts, pagination, authorization descriptions, safe errors and concrete responses are reconciled.
2. [Machine route inventory](../contracts/implemented-routes.json) and [operation table](api-operation-inventory.md), verified against initialized Express registrations and Nest metadata: **84 business operations plus 2 liveness aliases = 86 explicit registrations**. The management identity compatibility alias is included in the 84 baseline; no duplicate method/path pair exists.
3. Reproducible generation/drift validation plus **19 contract tests** comparing real routes/guards/permissions/statuses/path parameters and runtime ValidationPipe allowlists/required/null fields, checking response exposure, structural validity and negative drift controls. Existing HTTP suites now validate their actual responses against the consolidated schema.
4. A focused runtime correction: partial notification preference updates now preserve/return unchanged booleans instead of spreading undefined DTO fields over defaults. Empty updates are rejected as intended and audit changed-field names use supplied values. Existing PostgreSQL/HTTP tests include explicit regression assertions.
5. Documentation-only schema corrections for nullable profile strings, integer pagination, ISO expiry acceptance, nullable enums and error correlation. No approved permission/lifecycle rule was changed to make a contract pass.
6. [Historical draft comparison](../contracts/draft-reconciliation.json), [reconciliation findings](contract-reconciliation.md), [MVP readiness inventory](mvp-inventory.md), and an expanded [backend exit-gate register](../governance/BACKEND-EXIT-GATES.md) with status/evidence, remaining work and separate backend/frontend/production impact.
7. Independent-repository client-consumption guidance and recommended policy-gated CU-BE-010 scope. No frontend, shared parent repository, chat/DM/file/call code or unrelated business feature was created.

## Contract decisions and compatibility

The domain operation IDs remain intact. Unified IDs use consistent method/path names and retain x-domain-operation-id mappings; switching client-generation inputs can change generated function names and needs consumer review. Existing health and management identity aliases remain explicit rather than being silently removed/deprecated.

Nullable profile strings now match actual accepted/serialized values. Existing invitation expiry DTOs accept ISO dates as well as date-times; this is documented instead of silently tightening runtime validation. The normalized own-staff emailNormalized field remains on exactly the existing own-staff identity paths; no customer/member exposure is added. Intentional authentication token/enrollment/recovery disclosures remain restricted to authentication response schemas. Unsupported/private internals are not promoted into generalized responses.

The old YAML integration baseline has 29 operations, 27 matching implemented paths/methods and 2 unimplemented references. Its generic 200 statuses and missing per-route schemas are not authoritative. The communications YAML has four proposed operations and zero implemented matches. The fuller Markdown communications inventory also remains unimplemented. These files are retained as historical/planning inputs, not merged into the deployed surface.

## Executed validation

| Check                                                       | Actual outcome                                                                                                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma format / validate / generate                         | Passed, pinned 7.10.1                                                                                                                                                           |
| Schema/migration preservation                               | 40 models and seven existing migrations; no new migration or dependency introduced                                                                                              |
| Disposable PostgreSQL migrations                            | Seven migrations apply successfully; existing historical upgrade fixtures retained                                                                                              |
| Disposable migrate status / supported drift / repeat deploy | Up to date; no difference detected; repeat deploy has no pending migration                                                                                                      |
| Configured local application database status                | **PENDING / environment blocker:** read-only npm run prisma:migrate:status exits 1; all seven migrations unapplied on local circleup. No migration/reset applied to that target |
| Foundation/customer/management unit tests                   | 19 passed                                                                                                                                                                       |
| Database connection integration                             | 1 passed                                                                                                                                                                        |
| Domain PostgreSQL tests                                     | 25 passed                                                                                                                                                                       |
| Customer HTTP tests                                         | 19 passed                                                                                                                                                                       |
| Management HTTP tests                                       | 18 passed                                                                                                                                                                       |
| Workspace HTTP tests                                        | 22 passed                                                                                                                                                                       |
| Plan/task HTTP tests                                        | 28 passed                                                                                                                                                                       |
| Assistance HTTP/worker tests                                | 24 passed                                                                                                                                                                       |
| Notification HTTP/delivery tests                            | 20 passed, including expanded preference regression assertions                                                                                                                  |
| Contract reconciliation tests                               | 19 passed                                                                                                                                                                       |
| Combined executed automated tests                           | **195 passed**, including all original 176; no tests left skipped                                                                                                               |
| Existing compiled worker process checks                     | Passed as part of assistance/notification suites                                                                                                                                |
| Build / TypeScript typecheck                                | Passed                                                                                                                                                                          |
| ESLint / Prettier                                           | Passed                                                                                                                                                                          |
| OpenAPI generation / validity / exact regeneration checks   | Passed for six domain artifacts and unified 84+2 surface, route inventory/table and draft comparison                                                                            |
| Dependency audit                                            | Zero known vulnerabilities                                                                                                                                                      |
| Git diff whitespace check                                   | Passed                                                                                                                                                                          |

Real database suites use uniquely named disposable local PostgreSQL databases. Authentication/session checks and service responses in those HTTP suites are real; external mail/gateway behavior remains controlled test adapters. Contract metadata/DTO tests use a database-stubbed initialized AppModule for introspection and real ValidationPipe behavior, not a claimed full database E2E for every generated example. Structural validity uses Swagger Parser, and the focused instance validator checks emitted response constraints. This is not exhaustive branch coverage or certification of every downstream client generator.

Only the foundation tests' synthetic Probe routes are exempted from response-schema interception; they are not registered by the production AppModule. Actual route registration is checked independently, so missing or undocumented production routes still fail. Initial runs correctly exposed the preference response omission; the broad privacy scanner also needed a narrowly documented exception for the existing own-staff email field, and fixture-only Probe routes needed separate handling. Final tests pass without weakening production response allowlists.

The full prior suite was executed with response assertions; its notification failures from partial preference output were resolved and that suite re-executed successfully with regression assertions. Failed initial runs and the configured-target pending migration status are not reported as passes. Disposable schema readiness does not prove the configured application database is ready.

## Remaining decisions and blockers

- Approved MVP chat/DM/file sharing, reporting/blocking/realtime/communication privacy and task discussion/supporting files are missing; models/placeholders are not working services. No calling requirement is added to MVP 1.0.
- Production provider acceptance/delivery, secure durable credential-mail key management, secret custody/rotation, MFA break-glass, trusted proxy/rate-limit deployment, worker supervision/monitoring, production migration/rollback and backups remain unverified.
- Notification defaults/event-recipient/preview integration, retention/erasure/holds, invitation lifetime policy, legacy assignment evidence, duplication semantics and account/workspace closure exceptions remain open as qualified in the exit-gate matrix.
- The configured local target is unmigrated and blocks business-flow integration there until reviewed deployment to an authorized environment. Public liveness is not schema readiness. No production target was probed or changed.
- Domain clients must review the canonical ID mapping and pin an approved immutable artifact/version/hash. No frontend repository, client generation, remote CI, deployment or cross-system E2E was executed in this ticket.

The existing working tree includes prior-ticket changes and supplied documentation/deletions. Those were preserved; nothing was committed or pushed. No production data, application-target schema, provider configuration, retention/key policy or customer/staff identity architecture was changed by this inventory work.

## Recommended CU-BE-010

Policy-gated workspace group chat foundation: room/message/reply/reaction/read-cursor behavior, active-member privacy, lifecycle/subscription revocation and targeted PostgreSQL/HTTP/realtime tests. Obtain explicit history/edit/delete/moderation/retention decisions first; schedule DM and private file/scan workflows in their own approved scopes and keep notification contracts synchronized. Production operational gates need their own decisions and evidence. Stop here for CU-BE-009 review.
