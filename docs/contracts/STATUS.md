# Implemented contract status — CU-BE-012

## CU-BE-014A.1 implemented addendum — 2026-11-01

[Privacy-review domain OpenAPI](privacy-review.openapi.json) now describes four actually registered, authenticated self-only intake/read operations. The [reviewed design](CU-BE-014A.1-privacy-review.design.openapi.json) remains unchanged; [implementation evidence](../privacy/cu-be-014a1-completion.md) records validation. Canonical v0.13.0/compatibility artifacts and the registered-route inventory include **158 business operations plus two liveness aliases** across twelve domain documents. Privacy intake remains disabled outside operation-owned synthetic test databases; registration is not real-data or production activation approval. No cancellation, staff privacy capability, export or lifecycle execution is included. Existing historical contract entries follow.


Canonical: [circleup-api-v0.12.0.json](circleup-api-v0.12.0.json), **135 business + two liveness operations**, nine domain documents including [files.openapi.json](files.openapi.json). Earlier 0.9/0.10/0.11 filenames remain generated aliases; info.version is authoritative. Original REST paths remain; chat/DM DTOs now allow clean owned file IDs and attachment-only messages under existing author/version/deadline rules. File transport/scanning stay disabled until reviewed operational activation. [File behavior](../files/implementation.md), [operations](../files/operations.md) and [migration](../files/migration.md) describe limits and open gates. Configured development migration nine and ten remain pending separately authorized deployment. No frontend or production acceptance is inferred.

CU-DM-009 v3.6 now fixes ten first-contact requests per rolling hour; the older missing-budget gate below is historical and superseded. No other locked business rule is changed.

## Earlier CU-BE-011 evidence (historical)

# Implemented contract status — CU-BE-011

Canonical: [circleup-api-v0.11.0.json](circleup-api-v0.11.0.json), **124 business + 2 liveness operations**, eight domain documents including [dm.openapi.json](dm.openapi.json). Earlier v0.9.0/v0.10.0 filenames remain generated aliases; info.version is authoritative. Workspace/chat/auth operation paths and v3.4 invitation requirements remain unchanged.

DM rule authority is v3.5 CU-DM-001–008. See [behavior/configuration gates](../direct-messages/implementation.md), [socket payloads](../direct-messages/events.v1.json) and [completion](../direct-messages/cu-be-011-completion.md). No staff evidence browsing, automatic reopening, file transport or production-readiness approval is implied. Migration nine is pending controlled deployment on the configured database.

## Earlier contract evidence (historical)

# Implemented contract status — CU-BE-010

Canonical current contract: [circleup-api-v0.10.0.json](circleup-api-v0.10.0.json), 100 business operations and two liveness aliases. Seven domain documents include [chat.openapi.json](chat.openapi.json). Socket events: [events.v1.json](../chat/events.v1.json). The older v0.9.0 filename is a generated compatibility alias to the current document, not an immutable historic snapshot; `info.version` is authoritative.

Invitation preview now discloses chat policy. Acceptance requires recorded current preview and, after policy changes, explicit matching historyPolicyVersion. Existing route paths and token format persist. Review [chat implementation/compatibility notes](../chat/cu-be-010.md) before client integration.

DMs, file transport and frontend integration remain unimplemented. Voice/video remain v1.1. Generated contracts and passing local tests do not approve production release.

## Earlier CU-BE-009 evidence (historical)

# Current contract authority — CU-BE-009

The implemented integration reference is [circleup-api-v0.9.0.json](circleup-api-v0.9.0.json): 84 business operations plus 2 registered liveness aliases. It is a reproducible review candidate, not a complete MVP or production-readiness assertion. The six domain JSON documents remain independently generated and validated; original IDs are retained there and mapped by x-domain-operation-id in the unified artifact.

See [actual route inventory](implemented-routes.json), [historical draft comparison](draft-reconciliation.json), [reconciliation findings](../readiness/contract-reconciliation.md) and [remaining MVP work](../readiness/mvp-inventory.md). Earlier YAML baseline/addendum content is historical/planned, not executable API authority. The older status notes below are retained as ticket history and superseded by this section where they describe implementation that has since landed.

# API contract verification
This YAML parses and inventories key routes; its endpoint-level request bodies and precise success response schemas are **NOT fully specified**. This is NOT a freeze-ready OpenAPI. Codex BE-009 must complete it with explicit path/query/request/response DTOs, authorization/error schemas, examples, and generated validation before frontend client generation.

## CU-BE-003 implemented customer subset

`customer-auth.openapi.json` is generated from the implemented customer authentication and identity controllers and validated with Swagger Parser. `npm run openapi:validate` checks both validity and exact regeneration drift. It documents 12 operations, explicit input/output/error DTOs and the customer bearer scheme. This does not freeze or validate the unimplemented workspace/management/communications drafts; those remain subject to CU-BE-009.

## CU-BE-004 implemented management subset

`management-auth.openapi.json` is generated from the implemented staff authentication/onboarding/invitation controllers, validated with Swagger Parser, and checked for regeneration drift alongside the preserved customer artifact. It documents 18 operations and staffBearer, including the existing /management/me path as a compatibility alias. Setup proofs are restricted body credentials, not staff access JWTs. Full management business and communications contracts remain draft/unimplemented.

## CU-BE-005 implemented workspace subset

`workspaces.openapi.json` is generated and validated from the implemented workspace/membership/invitation/ownership controllers: 19 operations using customerBearer. The customer-auth and management artifacts remain separate and their regeneration/drift checks are preserved. Every implemented workspace response uses an explicit projection; invitation inspection/acceptance is the documented authenticated matching-email pre-membership exception. Full product contracts, task routes and realtime delivery remain later tickets.

## CU-BE-006 implemented plan/task subset

`plans-tasks.openapi.json` documents 17 generated, validated operations using customerBearer, explicit requirement/version/status/assignment/collaborator inputs and projected responses. The original customer, staff and workspace contracts retain their independent drift checks. Plans/tasks mutations require version; lifecycle delete returns the updated resource. Duplication, volunteering/assistance and delivery remain unimplemented. Read ../plans/behavior.md for authorization, timestamp nullability and restoration semantics.

## CU-BE-007 implemented volunteering/assistance subset

assistance.openapi.json covers nine generated and validated customer operations: claim, request/list/inspect assistance, helper accept/decline, reviewer approve/reject and permitted cancellation. Task/request version inputs and scoped status/time-only outputs are explicit. Existing 66 customer/staff/workspace/plan-task operations retain independent generation checks. Background processing has no public route. No external notification delivery or communications contract is implemented.

## CU-BE-008 implemented notifications subset

notifications.openapi.json adds six customer inbox/preferences operations and three explicitly authorized management delivery operations (health, audited DEAD replay and explicit soft retirement). It defines independent customerBearer/staffBearer schemes and strict request/response projections. The existing 75 operations retain their independent generated contract checks. Worker execution has no public control route. Provider activation and durable credential transport are separate release gates; no push or communications contracts were implemented.
