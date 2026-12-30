# Recipient-declined ownership transfers

CU-BE-OWNERSHIP-DECLINE-001, owner approval 2026-11-08. Development implementation/disposable PostgreSQL testing only. Configured-local migration and lifecycle execution are not authorized. This adds to the existing transfer system and preserves the approved R-01 optional transfer-or-retain policy.

## HTTP and permissions

`POST /api/v1/workspaces/{workspaceId}/ownership-transfers/{transferId}/decline`, authenticated customer bearer, strict JSON `{}` body; no reason, recipient override, force field or idempotency key is needed. UUID path parameters and existing rate-limit, verified ACTIVE customer/session guards apply. Cache-Control/no-store and safe error envelopes remain unchanged.

200 returns the existing TransferResponse: id, workspaceId, fromUserId, toUserId, status=DECLINED, initiatedAt, acceptedAt=null, expiresAt. No new personal fields. The natural idempotency identity is the exact workspace/transfer/designated customer; authorization is rechecked on every invocation.

| Actor / context                                                                                                               | Outcome                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Live verified ACTIVE designated recipient; current ACTIVE MEMBER/ADMIN; ACTIVE GROUP/BUSINESS                                 | May decline unexpired PENDING                                                         |
| Same designated customer, live ACTIVE membership (including OWNER gained via a later separate transfer); same DECLINED record | 200 same record; no write/event, even after original expiry or a later valid transfer |
| OWNER/ADMIN/another member who is not the designated recipient                                                                | Scoped 404; role cannot substitute for consent                                        |
| Foreign workspace/customer/transfer pair or removed recipient                                                                 | Scoped 404                                                                            |
| Staff JWT, inactive/unverified/revoked/rotated/expired customer session or mismatched family                                  | 401; no realm or email-based identity merge                                           |
| PERSONAL                                                                                                                      | 403 shared-workspace boundary                                                         |
| ARCHIVED                                                                                                                      | 409; no transfer decision or idempotent replay mutation                               |
| DELETED/unsupported lifecycle state                                                                                           | Scoped 404; no restoration                                                            |
| Accepted/cancelled/expired transfer, owner-pointer conflict or invalid decision context                                       | 409                                                                                   |
| Invalid UUID/body or extra reason/force fields                                                                                | 400                                                                                   |
| Existing route rate limit                                                                                                     | 429                                                                                   |
| Required decline enum/history/delete guards missing or not enabled                                                            | 503 before workspace/transfer mutation                                                |

No new public list/history endpoint or staff override is added. Existing own-transfer R-01 assessment provides permitted owner-facing declined state. The new REST registration raises totals to **159 business + 2 liveness = 161**. Unrelated domain and Socket.IO contracts remain unchanged.

## Transition and replay matrix

| Stored state               | Recipient decline                                                     | Existing accept/cancel                                       |
| -------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| Unexpired PENDING          | DECLINED, owner/roles unchanged                                       | Existing explicit recipient acceptance or owner cancellation |
| Expired stored PENDING     | Never DECLINED; normally commit existing EXPIRED audit and return 409 | Existing expiry resolution                                   |
| DECLINED                   | Exact still-authorized replay only; no new effect                     | 409; no reopening or terminal rewrite                        |
| ACCEPTED/CANCELLED/EXPIRED | 409                                                                   | Existing terminal semantics unchanged                        |

Expiry uses PostgreSQL clock_timestamp, not a caller clock. If expiry crosses between precheck and final SQL guard, the guard rejects the write and the API returns conflict; no successful decline is fabricated and a later existing mutator can resolve stale stored PENDING. A DECLINED replay concerns a completed refusal, so passing its old expiry does not change it. Replay after a newer acceptance still requires the same designated recipient's live eligibility and does not change the newer owner.

A declined request releases the existing PENDING-only unique slot. The OWNER may start a new request to the same or a different eligible recipient under all existing initiation rules. No automatic replacement, anti-abuse bypass, default expiry or new numerical limit is introduced.

## Transaction and database integrity

Use the existing actor User lock, then workspace advisory/parent-row lock. Customer/session-family, ACTIVE shared scope and designated membership are rechecked in the transaction before state changes. Acceptance/cancel/archive/delete/departure already take the same workspace lock; recipient status writes conflict with the actor lock. The new action uses the established bounded three-attempt deadlock/serialization retry pattern with existing 5 s acquisition/15 s transaction budgets. Test deadlines are unchanged. An assessment or optimistic UI result is not authorization.

Migration **20261108000100_ownership_transfer_decline** appends DECLINED to TransferStatus, strengthens only its new transition branch in guard_ownership_transfer_history, and adds a DECLINED-only physical-delete guard. Original identity/expiry/terminal immutability checks remain intact. A new decline must come from PENDING through UPDATE, in ACTIVE shared context with the current owner and eligible recipient, with expiry rechecked after locks against the server clock. Existing one-OWNER triggers, distinct participants, chronology/acceptedAt pair, composite membership FKs, pending uniqueness and other constraints/indexes remain unchanged. No backfill, status rewrite, new column/table/model or dedicated timestamp is added.

**Timestamp decision:** acceptedAt denotes acceptance and cannot be reused for refusal. Existing immutable AuditEvent.createdAt records the decline audit transaction using its existing native transaction-time source/precision. It is not relabelled as a wall-clock commit timestamp; the immutable event is the transition-time evidence. No invented declinedAt, reason, updatedAt or historical timestamp is introduced. Endpoint state and minimal identifiers suffice for the approved client contract.

SQL guards enforce structural/context/time integrity; authenticated session/recipient authority and mandatory transactional audit/outbox creation remain application responsibilities. Direct privileged SQL is not a customer authorization mechanism. Existing least-privilege/runtime-owner/TRUNCATE/replication-role release gates remain open. Terminal DECLINED deletion is rejected; older physical-delete semantics are not silently rewritten as a new retention policy.

## Audit, notification and delivery

A winning transition creates one AuditEvent with workspace, actor=designated recipient, action OWNERSHIP_TRANSFER_DECLINED, entity=OwnershipTransfer, fromStatus=PENDING, toStatus=DECLINED and empty metadata. Audit creation, outbox event, owner notification and transfer update commit together; failure rolls everything back. Replays create none.

The new action is explicitly in the closed notification allowlist, classified AUTHORIZATION and routed through the existing WORKSPACE_NOTICE template. The current owner receives one existing in-app notification even when optional activity preferences are disabled. Event payloads carry only existing scoped workspace/entity/event IDs and entity type, not display names, emails, reasons or personal content. Outbox payload links its audit ID; notification payload uses its outbox event ID under existing conventions. Existing durable fanout/dedupe semantics apply. No new Socket.IO event, external email/push provider or delivery guarantee is introduced; queued email work remains governed by existing disabled-provider/authorization gates.

## R-01 future dialog and approval boundaries

Internal contract version **CU-BE-014A.2-R01-PREP/2** recognizes DECLINED with completed=false. Owner dependencies remain until a separately committed accepted transfer changes actual ownership. Own-transfer reads keep subject/membership/lifecycle restrictions; recipient/staff do not gain owner-history access. Assessments remain read-only, executionEnabled=false, deactivationAuthorized=false and require a final independent transaction-boundary recheck.

Future wording: **“Sarah declined your ownership-transfer request.”** Sarah is an example display name from an already authorized current member projection, not a new lookup or a name embedded in notifications. Use a neutral fallback if no authorized display name is available. Offer another eligible recipient, a new independently valid request, or retained ownership for future temporary deactivation. No frontend or deactivation execution is implemented.

R-02–R-04 and all unapproved proof, legal, retention, staff, capacity, provider, operational and production decisions remain open. Migration fifteen requires separate configured-local inspection, private backup, actual restore/rehearsal and explicit deployment authorization. The original cluster remains historical provenance only; this ticket never connects to it.
