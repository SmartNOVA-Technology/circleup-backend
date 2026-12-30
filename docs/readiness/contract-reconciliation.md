> CU-BE-013 current state: [canonical API v0.13.0](../contracts/circleup-api-v0.13.0.json), **154 business + 2 liveness operations**, eleven domain contracts. Task discussions, concrete report cases, purpose-bound staff moderation, independently reviewed author/reporter appeals and safe notifications are implemented. This supersedes older pending-feature/count statements below; it is not release approval. See [CU-BE-013 completion](../implementation/cu-be-013-completion.md), [authorization](../management/cu-be-013-authorization.md) and [exit gates](../governance/BACKEND-EXIT-GATES.md).

# CU-BE-011 extension

Current integration reference is ../contracts/circleup-api-v0.11.0.json: 124 business + 2 liveness operations, including 24 new private-DM operations. Prior domains remain covered by all 224 prior tests. DM schemas and guards trace to v3.5 CU-DM-001–008; socket contract is ../direct-messages/events.v1.json. No unrelated route paths changed. Historical counts below are superseded for current integration.

# CU-BE-010 contract extension

Current canonical artifact: [circleup-api-v0.10.0.json](../contracts/circleup-api-v0.10.0.json), 100 business + 2 liveness registrations. Six prior domains remain and chat adds 16 operations. Invitation DTOs include history disclosure/current-version acknowledgment. Explicit socket protocol: [events.v1.json](../chat/events.v1.json). The old v0.9.0 filename is a generated compatibility alias to current content, not an immutable historical contract.

The following CU-BE-009 count/evidence is historical; use current artifacts and CU-BE-010 completion evidence for integration.

# CU-BE-009 contract reconciliation

The integration reference for the implemented surface is [circleup-api-v0.9.0.json](../contracts/circleup-api-v0.9.0.json), a reproducible OpenAPI 3 document. It is a review candidate for implemented APIs, not a complete MVP contract or backend release approval. The API URL prefix remains /api/v1; artifact version 0.9.0 does not rename URL paths.

## Count and authority

Initialized Nest/Express registration contains **84 business operations plus 2 explicit public liveness routes = 86 method/path registrations**. There are no duplicate registered method/path pairs. The business baseline includes both /management/auth/me and its supported /management/me compatibility alias. /health and /api/v1/health are liveness aliases, not database readiness checks or extra business features. Implicit HEAD handling and CORS OPTIONS middleware are not separate controller registrations.

| Domain artifact              | Actual registered business operations |
| ---------------------------- | ------------------------------------- |
| customer-auth.openapi.json   | 12                                    |
| management-auth.openapi.json | 18                                    |
| workspaces.openapi.json      | 19                                    |
| plans-tasks.openapi.json     | 17                                    |
| assistance.openapi.json      | 9                                     |
| notifications.openapi.json   | 9                                     |
| Business total               | 84                                    |

See the [complete generated operation table](api-operation-inventory.md) and [machine inventory](../contracts/implemented-routes.json), including method/path, success status, actual guards, source controller/handler and authorization description. Controllers and Express registration are compared independently of Swagger.

The six domain artifacts remain generated/validated and retain their existing operation IDs. The unified artifact uses stable method/path-based IDs and records each original ID in x-domain-operation-id; client method names generated from the unified document can therefore differ from older domain clients without any HTTP path change. Preserve the mapping when switching a consumer. Aliases remain explicit; no undocumented removal/deprecation was invented.

## Findings and corrections

| Finding                                                                                              | Resolution                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nullable profile givenName/familyName/locale/timeZone were incorrectly emitted as object             | Corrected Swagger annotations to string/nullable, matching existing validation and serializer. Accepted profile values are unchanged                                                                                                                               |
| Partial notification preference PATCH omitted unchanged booleans                                     | Fixed undefined DTO fields overwriting defaults; response now returns complete preferences. Empty update rejection and audited changed-field names use defined values. Existing notification tests now assert full partial-PATCH response and reject empty updates |
| Query limit described as number despite IsInt                                                        | Documented integer, range 1–100, default 20; runtime unchanged                                                                                                                                                                                                     |
| Path UUID pipes not expressed by Swagger                                                             | Reflected actual ParseUUIDPipe bindings into required UUID path parameters; parameter names must match every placeholder                                                                                                                                           |
| DTO validation constraints missing from schemas                                                      | Shared normalizer mirrors available string/number/UUID/enum/regex/array-unique validators into generated request schemas, including inherited DTOs; required-field/allowlist behavior is tested with the real ValidationPipe                                       |
| Explicit empty/optional bodies and minimum update fields were ambiguous                              | Documented optional EmptyInput bodies and existing nonempty update rules for workspace/preferences and versioned plan/task requirements                                                                                                                            |
| Invitation/transfer expiry declared date-time but existing IsDateString accepts ISO date-only values | Contract now describes the existing ISO input acceptance instead of tightening runtime behavior; clients should send timezone-bearing timestamps. Default/maximum lifetime policy remains open                                                                     |
| Nullable enum ambiguity                                                                              | Explicit NULL enum representation where nullable values are already returned; runtime unchanged                                                                                                                                                                    |
| Error correlation format omitted                                                                     | Documented UUID correlation, HTTP_<status> code pattern, shared safe fallback error envelope and x-request-id response headers                                                                                                                                     |
| Own staff identity uses emailNormalized, unlike customer email                                       | Retained the existing own-staff compatibility projection on exactly the two staff identity paths; it is not permitted in customer/member responses. Any public renaming needs a versioned compatibility decision                                                   |
| Liveness missing from domain-only documents                                                          | Included both actual liveness routes in the consolidated document with concrete response schemas; preserved business-domain counts                                                                                                                                 |

Authentication schemes remain distinct customerBearer and staffBearer. Public password/challenge/refresh/invitation endpoints explicitly use security:[] because their authority is the restricted body proof, not a dashboard JWT. Active-session routes are checked against real guard metadata, including dedicated staff permissions. Imperative creator/assignee/admin permissions were reviewed against services and locked rules and remain covered by existing HTTP tests; generated guard metadata alone is not a proof of every business branch.

Responses have strict field allowlists. Intentional one-time credentials (tokens, TOTP enrollment/recovery disclosures) remain confined to their documented authentication responses; hashes/ciphertext/object keys/private request or reviewer text are not generalized into response schemas. Own account/profile and authorized invitation metadata retain their explicit approved PII projections. No return type is replaced with an unfiltered Prisma model.

DTO-bound bodies and query DTOs reject unknown fields. Endpoints with no body binding may ignore unsolicited bodies; clients must follow the documented absence of a body rather than treating ignored fields as authority. Locale/time-zone validation, email normalization, future expiry, lifecycle/permission and transactional constraints are also enforced server-side; OpenAPI is not a replacement for those checks.

## Historical and planned documents

[draft-reconciliation.json](../contracts/draft-reconciliation.json) is generated from the two historical YAML drafts, without mutating them. The integration baseline has 29 operations: 27 match implemented method/path pairs and 2 are unimplemented references (GET /management/staff and GET /management/operations/health). Matching does not make its old generic 200 responses or missing DTOs authoritative. Examples: register is 202, verification/logout are 204, creates are often 201. It omits most current routes, strict/version inputs and exact response projections.

The communications addendum has four declared operations; none is implemented. Its proposed DM/attachment routes and the larger communications Markdown inventory remain planning inputs, not deployed endpoints. Management delivery health is an implemented guarded outbox diagnostic and is not a substitute for the broader unimplemented operations-health draft. New full staff operations require their own approved permissions and contracts.

## Reproduction and integration

Run npm run openapi:generate, npm run openapi:validate and npm run test:contracts. Generation writes the unified document, route inventory/table and draft comparison; exact regeneration checks detect drift. Source annotations/shared normalizer are authoritative, not hand edits to generated JSON/Markdown.

The new tests compare registry/schema/guard/status/parameter metadata, validate every body/query DTO against generated shapes and unknown/missing fields, enforce response exposure rules and exercise negative controls. All existing HTTP suites also validate actual service responses against the consolidated schema through a test-only Supertest hook. Only the foundation test's two synthetic Probe routes are excluded; they are not in AppModule. Structural OpenAPI validity uses Swagger Parser. The focused instance checker covers the schema constraints emitted here; it is not a universal independent OpenAPI client certification, exhaustive route/status branch proof or frontend E2E test.

Each separate frontend repository should pin the reviewed versioned artifact plus release/hash and generate its own client. No shared parent repository, source symlink, frontend application or cross-repository client generation was created. Do not treat a changing working-tree candidate as an immutable published release. Review changes to operation IDs, field/nullable requirements, aliases and errors before updating consumers; publish breaking changes as a new contract version.
