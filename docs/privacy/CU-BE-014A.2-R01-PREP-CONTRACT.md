# R-01 — Internal ownership-dependency preparation contract

CU-BE-014A.2-R01-PREP, 2026-11-07; internal version 2 approved decline integration, 2026-11-08. **Non-executing internal backend contract.** The product owner approves optional per-workspace transfer **or retained ownership** for future temporary account deactivation. This replaces the earlier proposal to block shared owners. [Decision register](CU-BE-014-DECISION-REGISTER.md) and [actual completion evidence](cu-be-014-r01-prep-completion.md) govern current scope. No public API/DTO/socket event or lifecycle execution is registered.

## Approved product direction and current limits

An eligible customer may choose independently for every owned GROUP/BUSINESS workspace:

- **Transfer:** reuse the existing OWNER-authorized request/explicit recipient acceptance workflow. Acceptance must commit before a future deactivation relying on that choice. Creating a request, expiration, cancellation, local refusal or a stale assessment is never completed consent.
- **Retain:** temporary deactivation may retain ownership. ADMINs/MEMBERs keep their existing capabilities, nobody is automatically promoted, OWNER-only actions remain unavailable while the owner is inactive. Access returns only after separately verified eligible reactivation, with no automatic old-session resurrection.

Permanent account closure remains subject to accepted ownership resolution or separately confirmed dissolution; R-01 adds no closure shortcut. PERSONAL is excluded from this shared-workspace list and remains private/nontransferable. R-02–R-04 and all other unapproved execution/security/legal decisions stay open. No task/collaborator/timer/file/display/retention behavior is selected here.

This preparation service neither deactivates/reactivates nor creates proofs, policy snapshots, receipts, generations, sessions, transfers, cancellations, audit events or notifications. It does not activate A.1 intake or A.2-01 compatibility reads. No new feature flag or provider is introduced.

## Internal callers and authorization

`OwnershipDependenciesService` is provided/exported through WorkspacesModule for trusted backend composition. It is not attached to a controller. Methods require a CustomerContext (canonical customer user/session/family UUIDs), live verified ACTIVE/non-deleted customer eligibility, current non-revoked/non-rotated session and matching session family. ManagementContext, management JWT/audience and matching staff email confer no authority.

`assess(context, { proposals?: [{ workspaceId, recipientUserId }] })`:

- No subject-user query parameter exists. Unknown input keys (including subjectUserId/force), invalid IDs or duplicate workspace proposals are rejected.
- Resolve current ownership through Workspace.ownerUserId plus exact GROUP/BUSINESS kind. Validate current ACTIVE OWNER membership through existing WorkspaceAccess, not old membership/invitation history.
- A proposal outside that complete self-owned set is scoped not-found; it cannot query another owner's dependency or recipient state.
- ACTIVE, ARCHIVED and DELETED metadata is reported accurately for the current eligible owner. No room/task/file access is granted by a preparation result; deleted metadata uses the existing owner lifecycle scope, with OWNER permission and pointer checked conjunctively. Unknown/future terminal states fail closed.
- Call the existing ownership service's read-only preparation helper. Reuse shared/current-owner permissions, existing member/customer eligibility, pending-request uniqueness and accepted-history semantics. The existing initiate/accept/cancel actions remain unchanged. The separately approved recipient decline action is documented in [the ownership-decline contract](../workspaces/ownership-decline.md); no lifecycle execution action is added.

`transfer(context, workspaceId, transferId)`:

- Require existing ordinary read scope (ACTIVE/ARCHIVED), live active membership, and a transfer whose fromUserId is the subject. Foreign transfer IDs/pairs and recipient-as-sender queries are scoped not-found.
- Return only own request state, IDs and current ownership booleans, not current/recipient identities, profiles or private contact data.
- A former owner does not gain deleted-workspace access through historical transfer metadata. Deleted context remains unavailable until existing authorized conditions permit access.
- Historical completion and current ownership are distinct. An ACCEPTED request with acceptedAt is completed even after its expiry; if ownership later returns to the subject, the old transfer is still completed **and the current dependency exists again**.

Both methods authenticate within their own caller-visible transaction; helper methods also independently invoke the shared actor check. Existing A.2-01 account/workspace compatibility admission runs through WorkspaceAccess even with reads disabled. No omitted counter is fabricated as zero and no feature flag is enabled.

## Transaction consistency and stale results

Use the established User actor lock first, then ascending canonical workspace UUID advisory/row locks. A RepeatableRead transaction provides a coherent dependency set. Existing authorization, membership, role, owner pointer, pending transfer and recipient eligibility are read in the transaction. Serialization/deadlock aborts use the existing bounded pattern: three attempts maximum, maxWait 5 s / transaction timeout 15 s and existing small retry backoff. No new business proof/grace/expiry duration is invented.

“Read-only” means **no business-record writes**. Existing authorization uses SELECT row/advisory locks, so this is not a PostgreSQL SET TRANSACTION READ ONLY transaction. The implementation contains no create/update/delete/audit/outbox calls. Whole-database public-table fingerprints verify the lack of mutations.

`assessedAt` is database clock_timestamp floored to milliseconds; expiry is classified at this as-of instant. A pending expired row is shown with storedStatus PENDING/effectiveStatus EXPIRED and is not lazily rewritten. Only the existing mutation workflow may resolve it. The existing endpoints independently recheck expiry/permissions; preparation is advisory and never replaces that check.

No result is cached, persisted, signed, versioned as a policy snapshot or usable as proof. Workspace.version and assessedAt aid UI refresh only; they are not execution preconditions by themselves. The entire owned set is scanned, never silently truncated into partial authority. Large sets remain subject to the existing transaction budget; no new capacity threshold is invented. Q-11 execution/capacity approval remains open.

**Mandatory future final boundary:** independently authenticate/prove the action under its separately approved policy, lock the subject, rediscover and lock the complete relevant workspace set in order, reread ownership/member/recipient/transfer states and re-evaluate choices. A stale list, old ACCEPTED transfer, proposal eligibility or frontend “retain” selection cannot authorize deactivation. Abort/refresh if dependencies changed; no lifecycle execution transaction is implemented here.

## Typed result and minimized projection

The exported TypeScript interfaces are internal contracts, not decorated public DTOs. `OwnershipDependencyAssessment`:

```text
contractVersion: CU-BE-014A.2-R01-PREP/2
assessedAt: ISO UTC milliseconds
assessment: INFORMATION_ONLY
executionEnabled: false
deactivationAuthorized: false
requiresFinalTransactionRecheck: true
workspaces[]:
  workspaceId, name, kind (GROUP|BUSINESS), status (ACTIVE|ARCHIVED|DELETED)
  workspaceVersion, currentlyOwned: true
  pendingTransfer: null | {id, storedStatus, effectiveStatus, completed, expiresAt}
  transfer:
    contextAllowsInitiation, requestAvailable
    recipientProposed, recipientEligible (boolean|null), readyToRequest
    requiresRecipientAcceptance: true
  retainOwnership:
    approvedForFutureTemporaryDeactivation: true
    ownerOnlyFunctionsUnavailableWhileInactive: true
    automaticPromotion: false
```

No proposed-recipient ID is echoed; absent/nonmember/removed/inactive/unverified/self recipients all yield a minimized ineligible result. Eligible ADMIN/MEMBER candidates follow the existing helper only when the workspace is ACTIVE. ARCHIVED/DELETED proposals return recipientProposed=true, recipientEligible=false and readyToRequest=false without querying recipient eligibility, matching the existing transfer context gate. No email, profile, staff data, lifecycle reason, credential, generation or third-party ownership pointer is returned. Workspace names can contain personal data and are restricted to the current owner's scope; do not log this assessment.

`OwnTransferAssessment` contains contract/asOf/execution/recheck fields, own transferId/workspaceId/status/version, stored/effective transfer status, completed, currentlyOwned and ownershipDependencyStillExists. It contains no participant identity or workspace name.

Known statuses are **PENDING, ACCEPTED, CANCELLED, EXPIRED, DECLINED** under the separately approved CU-BE-OWNERSHIP-DECLINE-001 enhancement. ACCEPTED requires its real acceptedAt. DECLINED is terminal, acceptedAt remains null, completed=false; current ownership remains a dependency unless a separate later accepted transfer actually changes it. Pending/cancelled/expired also never count as completion. Unknown states or contradictory timestamps still fail closed. This read-only assessment never performs a decline or other mutation.

## Future dialog composition — design only

**Title:** Before you deactivate your account

**Explanation:** You own one or more shared workspaces. You can transfer ownership to another eligible member or continue without transferring.

For each own row, show name/type/state, current ownership and existing pending state. Use the existing authorized member listing for candidate selection; this service adds no recipient directory or private contact disclosure. Transfer UI uses the existing POST ownership-transfers and recipient accept routes, with caller-supplied expiry under existing validation. No default/maximum expiry is invented. Reassess after every transfer action or conflict. Retain is an independent future choice for that row, with explicit retained-ownership/unavailable-OWNER-functions disclosure; no role or status changes merely from choosing it.

| Condition                                                           | Required handling                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pending/unaccepted request                                          | Show awaiting explicit acceptance; completed false; no deactivation grant                                                                                                                                                                                                                                                                                                                                                                                                            |
| Recipient refuses/does not accept                                   | Still not completed. **Approved DECLINED is explicit recipient consent refusal**, never ACCEPTED or CANCELLED. Show “Sarah declined your ownership-transfer request.” only with a display name already available through authorized membership projection; otherwise use a neutral declined notice. Choose another eligible recipient, submit a new independently valid request, or retain ownership for future temporary deactivation. No automatic replacement or lifecycle action |
| Cancelled/expired                                                   | Completed false; current owner dependency remains. An expired PENDING row is read-classified only; existing initiating/cancel/accept operations own lazy state changes                                                                                                                                                                                                                                                                                                               |
| Accepted                                                            | Refresh ownership set; normally disappears for old owner. Verify current state again; ownership can return later                                                                                                                                                                                                                                                                                                                                                                     |
| Archived/deleted                                                    | Preserve state and ownership; no transfer initiation while inactive. Do not restore/unarchive or expose ordinary deleted content through this dialog                                                                                                                                                                                                                                                                                                                                 |
| Concurrent ownership/version/membership change, failed finalization | Discard stale action assumptions, refresh/handle existing scoped errors; no optimistic “success” before committed acceptance                                                                                                                                                                                                                                                                                                                                                         |
| Multiple workspaces                                                 | Choices stay independent; accepting transfer for one does not resolve another                                                                                                                                                                                                                                                                                                                                                                                                        |
| Unknown/inconsistent state, unauthorized actor, unavailable schema  | Fail closed; no partial execution authority or privacy-revealing explanation                                                                                                                                                                                                                                                                                                                                                                                                         |

There is **no live deactivation CTA/API** supplied by this milestone. The approved wording is a future consumer design contract, not a frontend implementation or public operation. Existing safe errors/guards/no-store behavior remain unmodified.

## Remaining execution blockers

Proof methods/freshness/expiry, real lifecycle transactions/receipts/generation advancement, inactive identity handling, reactivation policy implementation, pending-work/timer semantics R-02, presentation R-03, file-context/accounting details R-04, legal/notice/retention/holds, staff authority and operational/capacity/rollout decisions remain separately gated. No automatic transfer cancellation, task cleanup, quota refund, blanket visibility, session resurrection or privacy exception is inferred from R-01.
