# CU-BE-014A.2 — Additive schema and API proposal

Design v0.2, 2026-11-07 (v0.1 architecture baseline accepted). **Proposed contracts only. No migration, registered route, generated canonical contract or client is changed.** [Decisions/tests](CU-BE-014A.2-DECISIONS-AND-TESTS.md) lists approval gates. A.1 keeps its exact immutable request schema and four operations.

## Current R-01 precedence — 2026-11-07

The [approved optional transfer-or-retain R-01 policy](CU-BE-014A.2-R01-PREP-CONTRACT.md) supersedes only older temporary-deactivation owner-blocking recommendations. It does not alter permanent closure/dissolution requirements or approve any other Q/R/C subdecision. The execution/schema/API proposals here remain unimplemented and separately gated; no new public contract is registered by R-01 preparation.

## Review revision — 2026-11-07

The owner accepted v0.1 **as an architecture baseline only** and authorized this documentation revision. No implementation/activation is authorized. The mechanics Q-01/Q-02/Q-03/Q-05/Q-06/Q-07/Q-09 and R-01–R-04 are **RECOMMENDED FOR OWNER APPROVAL**, not newly locked. B-01–B-10 and independently approved locked rules remain approved. Q-04/Q-08/Q-11/Q-12/Q-13/Q-14 and C-01–C-08 remain OPEN. [Final bounded A.2-01 specification](CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md) controls foundations only; all execution/proof/receipt proposals here belong to later slices.

## Proposed Prisma storage

This is a field-level design, not executable Prisma/SQL. Keep Prisma 7.10.1, prisma-client generator/import conventions and PostgreSQL adapter. Add only reviewed versioned migrations after authorization; preserve migrations 1–13 byte-for-byte. Model count remains 56 now. The candidate complete package adds six models, but independent slices may stage fewer; no final future count/migration identifier is approved.

| Existing object              | Proposed addition                                                            | Compatibility                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| UserStatus                   | CLOSED                                                                       | DEACTIVATED retained; DELETION_PENDING never remapped                                                                                                |
| User                         | lifecycleVersion Int default 0; authorizationGeneration BigInt default 0     | Version 0 means legacy/no new receipt evidence, not fabricated lifecycle history; increment generation for supported status/credential invalidations |
| WorkspaceStatus              | DISSOLVED; separately gated PERSONAL_RETIRED                                 | Explicit terminal states, no reuse of DELETED                                                                                                        |
| Workspace                    | authorizationGeneration BigInt default 0; terminalAt nullable Timestamptz(3) | Existing version remains optimistic workspace version; archivedAt/deletedAt retained                                                                 |
| Socket leases / claimed work | Captured account/workspace generations, nullable during expansion            | Current jobs/leases without evidence are drained or denied at activation, not silently assigned terminal consent                                     |
| Pending assistance           | Captured requester/helper account generations where needed for R-02          | Do not let reactivation revive a stale consent timer; legacy mapping and currently writable cancellation require review                              |

New identifiers are UUID, client keys UUID v4, hashes lowercase hex SHA-256 varchar(64), versions Int positive except source lifecycle version may be zero, generations BigInt nonnegative. Times are Timestamptz(3) with native `date_trunc('milliseconds', CURRENT_TIMESTAMP)` for creation/receipt defaults. Expiry/freshness settings have no default. All FK deletes/updates Restrict unless an individually reviewed future exception explicitly replaces that design; no cascade erasure.

| New model                   | Exact candidate fields / indexes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| LifecyclePolicySnapshot     | id UUID; version unique varchar(64); manifestDigest varchar(64); approvalReference varchar(128); methodPolicyCode varchar(64); proofFreshnessMs/proofValidityMs/receiptReadValidityMs nullable BigInt; noticePolicyRef nullable varchar(128); sourceStateAllowlist varchar(32)[]; activationApproved Boolean default false; createdAt. Immutable after issuance. Active policy must have finite positive reviewed settings and approval manifest; boolean alone cannot approve itself. No retention period or staff write permission is supplied                                                                                                                                                                                                                                                                                                             |
| LifecycleOperation          | id; subjectUserId FK User; workspaceId nullable FK Workspace; action varchar(32) DEACTIVATE/REACTIVATE/CLOSE_ACCOUNT/DISSOLVE_WORKSPACE; clientOperationId; clientInputDigest; intentDigest; sourceState varchar(32); expectedResourceVersion Int; sourceAccountAuthorizationGeneration BigInt (customer); sourceWorkspaceAuthorizationGeneration nullable BigInt; dependencyDigest; warningVersion varchar(64); policySnapshotId FK; state varchar(16) PREPARED/COMMITTED/CANCELLED; version Int default 1; createdAt; resolvedAt nullable; terminalAuditId nullable unique FK AuditEvent; terminalProofGrantId nullable FK LifecycleProofGrant; terminalClientActionDigest nullable varchar(64). Unique(subjectUserId,clientOperationId) across actions/resources; indexes(subjectUserId,id), (workspaceId,state). No raw dependency roster or reason JSON |
| LifecycleProofChallenge     | id; subjectUserId nullable FK (unresolved/decoy public attempts only); operationId nullable FK; policySnapshotId FK; purpose varchar(32); bindingDigest; verifierHash; locatorHmac nullable varchar(64); boundSessionId nullable FK Session; methodCode; createdAt/verifiedAt nullable/expiresAt/consumedAt nullable/revokedAt nullable. Fixed subject/binding; null subject can never yield a grant. Unique verifierHash; index(subjectUserId,purpose,expiresAt). Hash/custody algorithm requires security approval                                                                                                                                                                                                                                                                                                                                         |
| LifecycleProofGrant         | id; challengeId unique FK; operationId FK; subjectUserId FK User; boundSessionId nullable FK Session; purpose CONFIRM/CANCEL; intentDigest; sourceAccountAuthorizationGeneration; resultAccountAuthorizationGeneration nullable (customer generation, unchanged by dissolution); verifierHash unique; verifiedAt/expiresAt/consumedAt nullable/revokedAt nullable; receiptReadUntil nullable; createdAt. One-time execution, narrow same-result replay under reviewed receipt authority; no general scope list or management actor                                                                                                                                                                                                                                                                                                                           |
| AccountLifecycleReceipt     | id; operationId unique FK; subjectUserId FK User; action DEACTIVATE/REACTIVATE/CLOSE_ACCOUNT only; beforeStatus/afterStatus; sourceLifecycleVersion/resultLifecycleVersion; sourceAccountAuthorizationGeneration/resultAccountAuthorizationGeneration; proofGrantId unique FK; policySnapshotId FK; warningVersion; committedAt; auditId unique FK AuditEvent. Unique(subjectUserId,resultLifecycleVersion); index(subjectUserId,id). Immutable. Cancellation uses a matched operation audit and resolvedAt; it creates no account state receipt                                                                                                                                                                                                                                                                                                             |
| WorkspaceDispositionReceipt | id; workspaceId unique FK; operationId FK; kind SHARED_DISSOLUTION/PERSONAL_RETIREMENT; actorUserId FK User; ownerAtCommitUserId FK User; accountClosureReceiptId nullable FK AccountLifecycleReceipt; sourceStatus/sourceVersion/resultVersion; sourceArchivedAt/sourceDeletedAt nullable; sourceWorkspaceAuthorizationGeneration/resultWorkspaceAuthorizationGeneration; warningVersion; policySnapshotId FK; proofGrantId FK; committedAt; auditId unique FK AuditEvent. PERSONAL uses the closure operation/grant and receipt, not an independent public command. Immutable                                                                                                                                                                                                                                                                              |

Policy/challenge/proof fields and hashes are personal/security data, not anonymous metadata. Exact method-specific proof material, rate-limit configuration and review ownership are pending; do not store arbitrary user evidence in an untyped JSON escape hatch. Policy signing/custody approval is an out-of-band release process, not a new SUPER_ADMIN endpoint.

## SQL invariants proposed for database review

| ID   | Required invariant and exact intended semantics                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-01 | User lifecycleVersion/auth generation never decrease. Supported DEACTIVATED/CLOSED transition and reactivation require exact matching operation/account receipt/audit at deferred commit; before/after states and version increments must match. Preserve registration/verification and independent restrictions; receipt history never overrides current SUSPENDED eligibility                                                                                                                 |
| A-02 | CLOSED requires deletedAt equal closure receipt time; no normal transition out. DEACTIVATED from the new path has null deletedAt. Existing ambiguous legacy tombstones are not backfilled or made eligible; incompatible data blocks validation for review                                                                                                                                                                                                                                      |
| A-03 | Operation intent/subject/target/policy/source bindings immutable; only PREPARED v1 → COMMITTED or CANCELLED v2. Terminal state/outcome/audit immutable. Confirmation grant consumed exactly once in the same transaction; wrong purpose/actor/target/version rejected                                                                                                                                                                                                                           |
| W-01 | Workspace terminal state iff exactly one correct-kind disposition receipt exists, checked both ways at deferred commit. DISSOLVED requires GROUP/BUSINESS; PERSONAL_RETIRED requires PERSONAL and same-subject committed closure. terminalAt equals receipt time, generations/versions advance exactly once                                                                                                                                                                                     |
| W-02 | Initial ACTIVE-only shared dissolution and ACTIVE PERSONAL retirement retain deletedAt null and the existing deleted-state CHECK unchanged. Direct ARCHIVED/DELETED dissolution and any timestamp-preserving CHECK extension are deferred to separate review. No historical timestamp is cleared and no legacy CHECK is weakened in A.2-01                                                                                                                                                      |
| W-03 | Terminal state, owner/kind, timestamps and disposition cannot be rewritten/deleted/restored through ordinary roles. Preserve unique PERSONAL-per-owner and all immutable identity/FK/one-active-owner rules. Active historical OWNER membership is retained in terminal contexts; parent terminal denial prevents access                                                                                                                                                                        |
| W-04 | Normal INSERT/UPDATE/DELETE on workspace-context memberships, invitations/transfers, plans/tasks/collaborators/assistance, messages/comments/reactions/cursors, attachments/bindings and ordinary workspace moderation decisions must reject terminal parent state. Existing archived/task/epoch/window checks remain conjunctive. Lifecycle's reviewed preterminal cancellations occur before terminal state; immutable audit/control inserts are narrowly distinct from normal content writes |
| G-01 | Stored scan/job/lease publication compares current account/workspace generation plus lease token/deadline. Unknown or mismatched evidence never publishes READY/content/approval or revives reservations. Quota/physical-delete guards remain unchanged; no blanket lifecycle bypass                                                                                                                                                                                                            |
| P-01 | All new receipt/audit subject, realm, operation, before/after/version/policy and effect links consistent at deferred commit. Receipt/proof timestamps use DB ownership; future/spoofed timestamps, audit mismatch, orphan receipt or status-only terminal write rejected                                                                                                                                                                                                                        |

CHECKs cannot query other tables: receipt/state coupling and cross-context checks require constrained trigger functions, fixed search_path and explicit public-qualified relations, not fake CHECK subqueries. Extend guards through reviewed additive DDL; add/validate the replacement invariant under locks before removing a superseded predicate in the same migration. Do not leave an unenforced interval or drop/disable existing protection to pass tests. Some new enum values must be committed before a later migration uses them; stage expansion separately and keep writers disabled until guards/readers are complete. Exact SQL and grants still require review and disposable rehearsal.

For REACTIVATE bootstrap, clientChallengeId supplies the eventual operation client key; subject, source version and dependencies are resolved privately and pinned by the verified challenge. Unknown/unverified attempts create no executable operation. A material change before verification requires fresh preparation; no client-supplied inactive subject/version is trusted. Cancellation outcomes use the immutable operation.id/resolvedAt/terminalAuditId/terminalProofGrantId/terminalClientActionDigest tuple; they do not invent an AccountLifecycleReceipt effect. Each model id is its UUID primary key. SHARED_DISSOLUTION requires the same operation action DISSOLVE_WORKSPACE and one shared receipt per operation; PERSONAL_RETIREMENT requires the same CLOSE_ACCOUNT operation/proof as its accountClosureReceipt and the same subject/owner. The closure account receipt and PERSONAL receipt have distinct matching audit rows. Final proof freshness/expiry is rechecked at deferred commit validation; timestamp equality guards use the native millisecond floor, never client time. sourceAccountAuthorizationGeneration always denotes the customer; sourceWorkspaceAuthorizationGeneration is separately nullable. Workspace and customer generations must never be substituted for each other.

## REST operations proposed for review

All paths below are under `/api/v1`. All responses/errors are no-store with existing correlation headers/envelopes. No management endpoint, A.1 cancellation, export, purge, hold, PERSONAL-retirement public route or general status setter is added.

| Method/path                                                                          | operationId                   | Authority                                                                                             | Success                                                                              |
| ------------------------------------------------------------------------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| GET /me/lifecycle                                                                    | getOwnLifecycle               | ACTIVE customer                                                                                       | 200 safe projection                                                                  |
| POST /me/lifecycle/operations                                                        | prepareAccountLifecycle       | ACTIVE customer; DEACTIVATE/CLOSE_ACCOUNT only                                                        | 201 prepared; 200 exact key retry                                                    |
| GET /me/lifecycle/operations/{operationId}                                           | getOwnLifecycleOperation      | ACTIVE customer; subject-scoped, no global lookup                                                     | 200 own operation                                                                    |
| POST /me/lifecycle/operations/{operationId}/proof-challenges                         | challengeAccountLifecycle     | ACTIVE subject; matching PREPARED action/version                                                      | 202 challenge acknowledgment                                                         |
| POST /workspaces/{workspaceId}/dissolution-operations                                | prepareWorkspaceDissolution   | Eligible current OWNER only; approved source-state slice                                              | 201 prepared; 200 exact retry                                                        |
| POST /workspaces/{workspaceId}/dissolution-operations/{operationId}/proof-challenges | challengeWorkspaceDissolution | Same eligible OWNER, exact subject/workspace/action                                                   | 202 challenge acknowledgment                                                         |
| GET /workspaces/{workspaceId}/dissolution-receipt                                    | getOwnDissolutionReceipt      | ACTIVE initiating customer, matching retained owner/receipt; metadata only, never ordinary room scope | 200 minimal own receipt; others/missing 404                                          |
| POST /customer-lifecycle/reactivation/challenges                                     | challengeReactivation         | Public anti-enumerating initiation; proof not yet established                                         | 202 identical acknowledgment                                                         |
| POST /customer-lifecycle/challenges/{challengeId}/verify                             | verifyLifecycleChallenge      | Possession of matching challenge plus approved independent proof strategy                             | 200 operation + restricted grant; failure generic 401; unknown policy 503            |
| POST /customer-lifecycle/operations/{operationId}/confirm                            | confirmLifecycleOperation     | Lifecycle grant; exact subject/action/resource/session/generation; current eligibility rechecked      | 200 ACCOUNT_EFFECT/WORKSPACE_EFFECT or authorized read-only exact replay             |
| POST /customer-lifecycle/operations/{operationId}/cancel                             | cancelLifecycleOperation      | Separate CANCEL grant; PREPARED version/current restrictions                                          | 200 CANCELLATION outcome from the immutable operation/audit tuple; no effect receipt |
| GET /customer-lifecycle/operations/{operationId}/outcome                             | getLifecycleOutcome           | Approved finite receipt-only grant authority; no normal inactive access                               | 200 minimal receipt                                                                  |

No action silently expands source-state policy. Missing proof method/settings or incomplete compatibility admission returns generic 503 `HTTP_503` even if an operation is prepared. Public challenge failures must not reveal account existence/status, historic contact, workspace or legal restriction. Rate limits/response timing and decoy storage require security review; no new numeric abuse policy is chosen here.

## DTOs, idempotency and optimistic concurrency

Output UUIDs are canonical lowercase; timestamps use ISO UTC with exactly millisecond precision and Z; generations are canonical decimal strings, not JavaScript numbers. All objects closed, fields required unless explicitly optional; UUID path fields validated after authentication where applicable. Body integers are real JSON integers without coercion; unknown/null/duplicate query keys rejected. No input actor, User status, account ID, staff role, proof time, expiry, force flag, hold or retention override. Secret factor responses are no-store/redacted. `response` is an opaque transport string, not approval of any factor or arbitrary evidence; the approved method must validate its exact strategy schema before grant issuance. Proposed 8,192-character transport cap needs security review.

Client request canonical bytes, UTF-8/no trailing newline: `JSON.stringify(["CU-BE-014A.2/2", canonicalSubjectUuid, action, canonicalWorkspaceUuidOrNull, expectedResourceVersion])`. Store SHA-256 clientInputDigest. Server intent bytes: `JSON.stringify([clientInputDigest, sourceState, sourceAccountAuthorizationGenerationDecimal, sourceWorkspaceAuthorizationGenerationDecimalOrNull, policyVersion, warningVersion, dependencyDigest])`; store SHA-256 intentDigest and bind proof to it. Dependency digest is a keyed HMAC-SHA-256 under a separately approved lifecycle key and covers sorted relevant membership/owner/transfer/invitation/assistance identities, eligibility/state/version and source lifecycle metadata, not free text; transient query time is excluded. Never hash a truncated dependency set: exceeding the approved bounded scan/capacity limit blocks preparation without partial authority. Changes to relevant sets must invalidate confirmation even if Workspace.version did not increment.

Unique subject/clientOperationId spans all actions/resources. Same key and client digest returns the original prepared snapshot/result, not a refreshed intent; evaluate confirmation availability separately. Changed kind/target/expected version conflicts. A new operation is required after material dependency changes; no mutation of the old intent. Creation expectedCreateVersion is exactly 0. Confirm/cancel require expectedOperationVersion 1 plus a unique clientConfirmationId/clientCancellationId, bound to that action/intent; store final nonce digest in the immutable terminal audit. Exact authorized retries return the same result without new audit/events; alternate nonce/intent/stale version conflicts. Replayed consumed proof is never a second execution grant. Old session revocation may prevent normal reads; only the separately reviewed receipt-only authority may return a post-freeze result.

Errors: preserve existing SafeExceptionFilter exactly: `{code: "HTTP_<status>", message, correlationId}`; fixed messages Invalid request (400), Not found (404), Internal server error (500), Request failed (other statuses). No new reason field or detailed lifecycle code. 400 syntax/unknown input; 401 invalid/expired/revoked proof/session with generic text; 403 known actor lacks allowed role; 404 absent/foreign operation/workspace/receipt with identical envelope; 409 stale version/dependency or incompatible lifecycle/restriction (`HTTP_409` / `Request failed`, no hold evidence); 429 existing or separately approved throttles; 503 unconfigured policy/unsupported lifecycle/compatibility capability. Do not expose constraint names, SQL, contacts or proof data. Transaction rollback includes proof consumption and audits.

## OpenAPI 3.0.3 proposal

The self-contained embedded document below is **design-only** and must not be added to supported-route/canonical generation. It defines closed DTOs and proposed operation IDs/security/responses. Approval of the concrete proof strategy and policy remains an implementation blocker even if this transport contract parses. ACTIVE customer vs restricted grant guards remain separate backend checks; OpenAPI security labels alone enforce nothing. Existing canonical APIs and Socket.IO contracts are unchanged.

```json
{
  "openapi": "3.0.3",
  "info": {
    "title": "CircleUp CU-BE-014A.2 proposed lifecycle contract \u2014 NOT IMPLEMENTED",
    "version": "0.2.0"
  },
  "servers": [
    {
      "url": "/"
    }
  ],
  "paths": {
    "/api/v1/me/lifecycle": {
      "get": {
        "operationId": "getOwnLifecycle",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/LifecycleProjectionResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        }
      }
    },
    "/api/v1/me/lifecycle/operations": {
      "post": {
        "operationId": "prepareAccountLifecycle",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/LifecycleOperationResponse"
          },
          "201": {
            "$ref": "#/components/responses/LifecycleOperationResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PrepareAccountInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/me/lifecycle/operations/{operationId}": {
      "get": {
        "operationId": "getOwnLifecycleOperation",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/LifecycleOperationResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "operationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/me/lifecycle/operations/{operationId}/proof-challenges": {
      "post": {
        "operationId": "challengeAccountLifecycle",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "202": {
            "$ref": "#/components/responses/ChallengeAcknowledgmentResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "operationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ChallengeInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/workspaces/{workspaceId}/dissolution-operations": {
      "post": {
        "operationId": "prepareWorkspaceDissolution",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/LifecycleOperationResponse"
          },
          "201": {
            "$ref": "#/components/responses/LifecycleOperationResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "workspaceId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PrepareDissolutionInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/workspaces/{workspaceId}/dissolution-operations/{operationId}/proof-challenges": {
      "post": {
        "operationId": "challengeWorkspaceDissolution",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "202": {
            "$ref": "#/components/responses/ChallengeAcknowledgmentResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "workspaceId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "operationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ChallengeInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/workspaces/{workspaceId}/dissolution-receipt": {
      "get": {
        "operationId": "getOwnDissolutionReceipt",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass. A consumed grant can only read its winning immutable outcome under approved finite policy, never authorize a new effect; expired/revoked grants deny restricted reads too.",
        "security": [
          {
            "customerBearer": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/CommittedWorkspaceOutcomeResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "workspaceId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/customer-lifecycle/reactivation/challenges": {
      "post": {
        "operationId": "challengeReactivation",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [],
        "responses": {
          "202": {
            "$ref": "#/components/responses/ChallengeAcknowledgmentResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ReactivationChallengeInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/customer-lifecycle/challenges/{challengeId}/verify": {
      "post": {
        "operationId": "verifyLifecycleChallenge",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass.",
        "security": [],
        "responses": {
          "200": {
            "$ref": "#/components/responses/GrantResponseResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "challengeId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/VerifyChallengeInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/customer-lifecycle/operations/{operationId}/confirm": {
      "post": {
        "operationId": "confirmLifecycleOperation",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass. A consumed grant can only read its winning immutable outcome under approved finite policy, never authorize a new effect; expired/revoked grants deny restricted reads too.",
        "security": [
          {
            "lifecycleGrant": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/CommittedLifecycleOutcomeResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "operationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ConfirmInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/customer-lifecycle/operations/{operationId}/cancel": {
      "post": {
        "operationId": "cancelLifecycleOperation",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass. A consumed grant can only read its winning immutable outcome under approved finite policy, never authorize a new effect; expired/revoked grants deny restricted reads too.",
        "security": [
          {
            "lifecycleGrant": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/CancelledOperationOutcomeResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "operationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CancelInput"
              }
            }
          }
        }
      }
    },
    "/api/v1/customer-lifecycle/operations/{operationId}/outcome": {
      "get": {
        "operationId": "getLifecycleOutcome",
        "tags": ["Proposed lifecycle \u2014 NOT IMPLEMENTED"],
        "description": "Design only; method/source-state/policy and legal/security approvals remain required. Responses are no-store. No execution until fail-closed capability gates pass. A consumed grant can only read its winning immutable outcome under approved finite policy, never authorize a new effect; expired/revoked grants deny restricted reads too.",
        "security": [
          {
            "lifecycleGrant": []
          }
        ],
        "responses": {
          "200": {
            "$ref": "#/components/responses/LifecycleOutcomeResponse"
          },
          "400": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "401": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "403": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "404": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "409": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "429": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "503": {
            "$ref": "#/components/responses/SafeErrorResponse"
          },
          "500": {
            "$ref": "#/components/responses/SafeErrorResponse"
          }
        },
        "parameters": [
          {
            "name": "operationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    }
  },
  "components": {
    "securitySchemes": {
      "customerBearer": {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "Existing customer access JWT; ACTIVE-only guard"
      },
      "lifecycleGrant": {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "Purpose/operation-bound opaque proof; finite policy pending approval"
      }
    },
    "schemas": {
      "SafeError": {
        "type": "object",
        "additionalProperties": false,
        "required": ["code", "message", "correlationId"],
        "properties": {
          "code": {
            "type": "string",
            "pattern": "^HTTP_[45][0-9]{2}$"
          },
          "message": {
            "type": "string",
            "enum": [
              "Invalid request",
              "Not found",
              "Internal server error",
              "Request failed"
            ]
          },
          "correlationId": {
            "type": "string",
            "format": "uuid"
          }
        }
      },
      "LifecycleProjection": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "accountState",
          "lifecycleVersion",
          "accountAuthorizationGeneration",
          "deactivationAvailable",
          "closureAvailable",
          "executionIsErasure"
        ],
        "properties": {
          "accountState": {
            "type": "string",
            "enum": ["ACTIVE"]
          },
          "lifecycleVersion": {
            "type": "integer",
            "minimum": 0,
            "maximum": 2147483647
          },
          "deactivationAvailable": {
            "type": "boolean"
          },
          "closureAvailable": {
            "type": "boolean"
          },
          "executionIsErasure": {
            "type": "boolean",
            "enum": [false]
          },
          "accountAuthorizationGeneration": {
            "type": "string",
            "pattern": "^(0|[1-9][0-9]*)$"
          }
        }
      },
      "PrepareAccountInput": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "action",
          "clientOperationId",
          "expectedCreateVersion",
          "expectedResourceVersion"
        ],
        "properties": {
          "action": {
            "type": "string",
            "enum": ["DEACTIVATE", "CLOSE_ACCOUNT"]
          },
          "clientOperationId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
          },
          "expectedCreateVersion": {
            "type": "integer",
            "enum": [0]
          },
          "expectedResourceVersion": {
            "type": "integer",
            "minimum": 0,
            "maximum": 2147483647
          }
        }
      },
      "PrepareDissolutionInput": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "clientOperationId",
          "expectedCreateVersion",
          "expectedResourceVersion"
        ],
        "properties": {
          "clientOperationId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
          },
          "expectedCreateVersion": {
            "type": "integer",
            "enum": [0]
          },
          "expectedResourceVersion": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483647
          }
        }
      },
      "LifecycleOperation": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "action",
          "workspaceId",
          "state",
          "version",
          "expectedResourceVersion",
          "warningVersion",
          "warning",
          "confirmationAvailable",
          "createdAt"
        ],
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "action": {
            "type": "string",
            "enum": [
              "DEACTIVATE",
              "REACTIVATE",
              "CLOSE_ACCOUNT",
              "DISSOLVE_WORKSPACE"
            ]
          },
          "workspaceId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "state": {
            "type": "string",
            "enum": ["PREPARED", "COMMITTED", "CANCELLED"]
          },
          "version": {
            "type": "integer",
            "enum": [1, 2]
          },
          "expectedResourceVersion": {
            "type": "integer",
            "minimum": 0,
            "maximum": 2147483647
          },
          "warningVersion": {
            "type": "string",
            "enum": [
              "DEACTIVATION_WARNING/1",
              "REACTIVATION_WARNING/1",
              "CLOSURE_WARNING/1",
              "DISSOLUTION_WARNING/1"
            ]
          },
          "warning": {
            "type": "string"
          },
          "confirmationAvailable": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "ChallengeInput": {
        "type": "object",
        "additionalProperties": false,
        "required": ["purpose", "expectedOperationVersion"],
        "properties": {
          "purpose": {
            "type": "string",
            "enum": ["CONFIRM", "CANCEL"]
          },
          "expectedOperationVersion": {
            "type": "integer",
            "enum": [1]
          }
        }
      },
      "ChallengeAcknowledgment": {
        "type": "object",
        "additionalProperties": false,
        "required": ["challengeId", "noticeCode"],
        "properties": {
          "challengeId": {
            "type": "string",
            "format": "uuid"
          },
          "noticeCode": {
            "type": "string",
            "enum": ["VERIFICATION_REQUIRED"]
          }
        }
      },
      "ReactivationChallengeInput": {
        "type": "object",
        "additionalProperties": false,
        "required": ["accountLocator", "clientChallengeId"],
        "properties": {
          "accountLocator": {
            "type": "string",
            "minLength": 1,
            "maxLength": 320
          },
          "clientChallengeId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
          }
        }
      },
      "VerifyChallengeInput": {
        "type": "object",
        "additionalProperties": false,
        "required": ["response"],
        "properties": {
          "response": {
            "type": "string",
            "minLength": 1,
            "maxLength": 8192,
            "writeOnly": true,
            "description": "Secret opaque transport envelope. No method is approved; the configured approved strategy must validate its concrete proof schema. Unconfigured strategies fail closed."
          }
        }
      },
      "GrantResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": ["operation", "grant", "expiresAt", "grantPurpose"],
        "properties": {
          "operation": {
            "$ref": "#/components/schemas/LifecycleOperation"
          },
          "grant": {
            "type": "string",
            "readOnly": true,
            "description": "Disclose once; no-store; never log. Not a customer/staff access or refresh token."
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time"
          },
          "grantPurpose": {
            "type": "string",
            "enum": ["CONFIRM", "CANCEL"]
          }
        }
      },
      "ConfirmInput": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "clientConfirmationId",
          "expectedOperationVersion",
          "warningVersion",
          "acknowledged"
        ],
        "properties": {
          "clientConfirmationId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
          },
          "expectedOperationVersion": {
            "type": "integer",
            "enum": [1]
          },
          "warningVersion": {
            "type": "string",
            "enum": [
              "DEACTIVATION_WARNING/1",
              "REACTIVATION_WARNING/1",
              "CLOSURE_WARNING/1",
              "DISSOLUTION_WARNING/1"
            ]
          },
          "acknowledged": {
            "type": "boolean",
            "enum": [true]
          }
        }
      },
      "CancelInput": {
        "type": "object",
        "additionalProperties": false,
        "required": ["clientCancellationId", "expectedOperationVersion"],
        "properties": {
          "clientCancellationId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
          },
          "expectedOperationVersion": {
            "type": "integer",
            "enum": [1]
          }
        }
      },
      "CommittedAccountOutcome": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "operationId",
          "erasurePerformed",
          "outcomeType",
          "accountLifecycleReceiptId",
          "action",
          "state",
          "accountState",
          "accountLifecycleVersion",
          "accountAuthorizationGeneration",
          "occurredAt",
          "nextAction"
        ],
        "properties": {
          "operationId": {
            "type": "string",
            "format": "uuid"
          },
          "erasurePerformed": {
            "type": "boolean",
            "enum": [false]
          },
          "outcomeType": {
            "type": "string",
            "enum": ["ACCOUNT_EFFECT"]
          },
          "accountLifecycleReceiptId": {
            "type": "string",
            "format": "uuid"
          },
          "action": {
            "type": "string",
            "enum": ["DEACTIVATE", "REACTIVATE", "CLOSE_ACCOUNT"]
          },
          "state": {
            "type": "string",
            "enum": ["COMMITTED"]
          },
          "accountState": {
            "type": "string",
            "enum": ["ACTIVE", "DEACTIVATED", "CLOSED"]
          },
          "accountLifecycleVersion": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483647
          },
          "accountAuthorizationGeneration": {
            "type": "string",
            "pattern": "^(0|[1-9][0-9]*)$"
          },
          "occurredAt": {
            "type": "string",
            "format": "date-time"
          },
          "nextAction": {
            "type": "string",
            "enum": ["LOGIN_REQUIRED", "NONE"]
          }
        }
      },
      "CommittedWorkspaceOutcome": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "operationId",
          "erasurePerformed",
          "outcomeType",
          "workspaceDispositionReceiptId",
          "action",
          "state",
          "workspaceId",
          "workspaceState",
          "workspaceVersion",
          "workspaceAuthorizationGeneration",
          "occurredAt"
        ],
        "properties": {
          "operationId": {
            "type": "string",
            "format": "uuid"
          },
          "erasurePerformed": {
            "type": "boolean",
            "enum": [false]
          },
          "outcomeType": {
            "type": "string",
            "enum": ["WORKSPACE_EFFECT"]
          },
          "workspaceDispositionReceiptId": {
            "type": "string",
            "format": "uuid"
          },
          "action": {
            "type": "string",
            "enum": ["DISSOLVE_WORKSPACE"]
          },
          "state": {
            "type": "string",
            "enum": ["COMMITTED"]
          },
          "workspaceId": {
            "type": "string",
            "format": "uuid"
          },
          "workspaceState": {
            "type": "string",
            "enum": ["DISSOLVED"]
          },
          "workspaceVersion": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483647
          },
          "workspaceAuthorizationGeneration": {
            "type": "string",
            "pattern": "^(0|[1-9][0-9]*)$"
          },
          "occurredAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "CancelledOperationOutcome": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "operationId",
          "erasurePerformed",
          "outcomeType",
          "cancellationOutcomeId",
          "action",
          "state",
          "operationVersion",
          "cancelledAt",
          "effectsApplied"
        ],
        "properties": {
          "operationId": {
            "type": "string",
            "format": "uuid"
          },
          "erasurePerformed": {
            "type": "boolean",
            "enum": [false]
          },
          "outcomeType": {
            "type": "string",
            "enum": ["CANCELLATION"]
          },
          "cancellationOutcomeId": {
            "type": "string",
            "format": "uuid"
          },
          "action": {
            "type": "string",
            "enum": [
              "DEACTIVATE",
              "REACTIVATE",
              "CLOSE_ACCOUNT",
              "DISSOLVE_WORKSPACE"
            ]
          },
          "state": {
            "type": "string",
            "enum": ["CANCELLED"]
          },
          "operationVersion": {
            "type": "integer",
            "enum": [2]
          },
          "cancelledAt": {
            "type": "string",
            "format": "date-time"
          },
          "effectsApplied": {
            "type": "boolean",
            "enum": [false]
          }
        }
      },
      "LifecycleOutcome": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/CommittedAccountOutcome"
          },
          {
            "$ref": "#/components/schemas/CommittedWorkspaceOutcome"
          },
          {
            "$ref": "#/components/schemas/CancelledOperationOutcome"
          }
        ],
        "discriminator": {
          "propertyName": "outcomeType",
          "mapping": {
            "ACCOUNT_EFFECT": "#/components/schemas/CommittedAccountOutcome",
            "WORKSPACE_EFFECT": "#/components/schemas/CommittedWorkspaceOutcome",
            "CANCELLATION": "#/components/schemas/CancelledOperationOutcome"
          }
        }
      },
      "CommittedLifecycleOutcome": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/CommittedAccountOutcome"
          },
          {
            "$ref": "#/components/schemas/CommittedWorkspaceOutcome"
          }
        ],
        "discriminator": {
          "propertyName": "outcomeType",
          "mapping": {
            "ACCOUNT_EFFECT": "#/components/schemas/CommittedAccountOutcome",
            "WORKSPACE_EFFECT": "#/components/schemas/CommittedWorkspaceOutcome"
          }
        }
      }
    },
    "responses": {
      "LifecycleProjectionResponse": {
        "description": "Authorized no-store result; creation/retry semantics specified per operation",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LifecycleProjection"
            }
          }
        }
      },
      "SafeErrorResponse": {
        "description": "Safe nonenumerating error; status semantics follow SafeExceptionFilter and the contract above",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/SafeError"
            }
          }
        }
      },
      "LifecycleOperationResponse": {
        "description": "Authorized no-store result; creation/retry semantics specified per operation",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LifecycleOperation"
            }
          }
        }
      },
      "ChallengeAcknowledgmentResponse": {
        "description": "Authorized no-store result; creation/retry semantics specified per operation",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ChallengeAcknowledgment"
            }
          }
        }
      },
      "GrantResponseResponse": {
        "description": "Authorized no-store result; creation/retry semantics specified per operation",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/GrantResponse"
            }
          }
        }
      },
      "LifecycleOutcomeResponse": {
        "description": "Authorized immutable LifecycleOutcome; no proof execution or state transition occurs on replay",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LifecycleOutcome"
            }
          }
        }
      },
      "CommittedLifecycleOutcomeResponse": {
        "description": "Authorized immutable CommittedLifecycleOutcome; no proof execution or state transition occurs on replay",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/CommittedLifecycleOutcome"
            }
          }
        }
      },
      "CommittedWorkspaceOutcomeResponse": {
        "description": "Authorized immutable CommittedWorkspaceOutcome; no proof execution or state transition occurs on replay",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/CommittedWorkspaceOutcome"
            }
          }
        }
      },
      "CancelledOperationOutcomeResponse": {
        "description": "Authorized immutable CancelledOperationOutcome; no proof execution or state transition occurs on replay",
        "headers": {
          "Cache-Control": {
            "$ref": "#/components/headers/NoStore"
          },
          "x-request-id": {
            "$ref": "#/components/headers/RequestId"
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/CancelledOperationOutcome"
            }
          }
        }
      }
    },
    "headers": {
      "NoStore": {
        "schema": {
          "type": "string",
          "enum": ["no-store"]
        }
      },
      "RequestId": {
        "schema": {
          "type": "string",
          "format": "uuid"
        }
      }
    }
  }
}
```

## v0.2 authoritative outcome and slice boundary

LifecycleOutcome is a discriminated union, not a generic effect receipt. ACCOUNT_EFFECT contains only account receipt/version/generation; WORKSPACE_EFFECT contains only workspace receipt/version/generation; CANCELLATION contains cancellationOutcomeId=operation.id and the immutable cancelled operation/audit time, with effectsApplied:false. Cancellation has no state-effect receipt, effective-state assertion or generation fields. SQL guards require CANCELLED v2, resolvedAt, matching terminalAuditId/terminalProofGrantId/terminalClientActionDigest and no AccountLifecycleReceipt or WorkspaceDispositionReceipt for that operation. Existing unrelated receipts are not deleted or reversed. Terminal cancellation fields and audit cannot be rewritten/deleted.

The v0.1 LifecycleReceipt/receiptId/effectiveState/authorizationGeneration DTO is superseded. The proposed general read path is now /customer-lifecycle/operations/{operationId}/outcome; the dissolution-specific receipt path remains a committed-workspace-only projection. These are changes to an unimplemented design, not canonical registered routes. Exact confirm replay is a read of the winning COMMITTED result; a winning cancellation causes confirm to conflict, and vice versa. Expired/revoked/foreign/consumed proofs cannot cause a new effect. A consumed winning proof may read only its own immutable result while its separately approved finite read authority remains valid. Q-04/C-05 policy and methods/durations remain unconfigured; no inactive receipt right is activated.

Account receipt/proof fields use sourceAccountAuthorizationGeneration/resultAccountAuthorizationGeneration; workspace receipts use sourceWorkspaceAuthorizationGeneration/resultWorkspaceAuthorizationGeneration. LifecycleOperation stores both namespaces separately where applicable. A workspace generation never stands in for a customer's current generation. Missing or mismatched terminal receipts fail closed even if a counter matches. A.2-01's only schema proposal is the three zero-only counters in its final specification; no enum, terminalAt, receipt/intent/proof/policy model, execution route or future invariant table in this document is in A.2-01 scope.

### Cancellation audit tuple (future execution slice only)

The cancellation outcome is derived from one immutable operation tuple, not a new model: cancellationOutcomeId=LifecycleOperation.id; operationVersion=2; cancelledAt=resolvedAt (database-owned millisecond-floored transaction time); effectsApplied=false. terminalAuditId references AuditEvent with actorUserId=subjectUserId, workspaceId=null (self-intent metadata, not a workspace-content action), entityType=LifecycleOperation, entityId=operation.id, action=LIFECYCLE_OPERATION_CANCELLED, fromStatus=PREPARED, toStatus=CANCELLED and exact metadata `{contractVersion:"CU-BE-014A.2/2",operationVersion:2,action:operation.action}`. terminalProofGrantId is the matching consumed CANCEL grant; terminalClientActionDigest pins the canonical cancellation nonce/intent without logging the raw key/proof. Deferred checks require all bindings and no effect receipt for this operation. Operation fields and audit are immutable after cancellation. No cancellation outbox/provider side effect is specified. These proposals are excluded from A.2-01.
