# CU-BE-011 implementation/test traceability

Canonical namespace: CU-DM-001–008, v3.5. No legacy BR-CHAT identifier was repurposed.

| Rule      | Enforcement                                                                     | Real integration evidence                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CU-DM-001 | DmService.context/request/decide; bound request SQL guard                       | Shared-active membership, verified/distinct accounts, no pre-consent content/socket, concurrent/crossing requests, recipient-only acceptance, explicit budget |
| CU-DM-002 | Accepted scope has no workspace dependency                                      | Both members leave, workspace archive/delete, messaging continues; new contact without live context denied                                                    |
| CU-DM-003 | Ordered user/pair locks, block checks, SQL closure/cancellation, no reopen path | Concurrent block/send, pending cancellation, both-direction private blocks, no unblock auto-reopen, socket revocation                                         |
| CU-DM-004 | Exact participant scopes; personal hiddenAt; no staff override                  | Nonparticipant workspace OWNER, staff audience, foreign message/cursor/reply/reaction denial; per-user sticky hide                                            |
| CU-DM-005 | Shared normalization/projections/revisions; DM clock/version guard              | Unicode boundaries, no-op/concurrent edits, original retry after edit, 15-minute boundary cases, tombstones/evidence                                          |
| CU-DM-006 | Scoped intake; report/version audit; no unapproved evidence browser             | Idempotent reports, shared report budget, denied workspace/staff evidence browsing, safe outbox and rollback                                                  |
| CU-DM-007 | No physical purge/TTL/provider invented                                         | Retained originals/revisions, legacy quarantine, PII/contract allowlists and open release gates                                                               |
| CU-DM-008 | Session/account/participant/block checks at HTTP/socket/dispatch; shared leases | Session/suspension revocation, cross-context controls, two-server shared cap/recovery, SQL invalid writes, all previous regression suites                     |

Staff evidence-read/case-resolution/appeals, blocked-report intake exceptions, reopening/repeat/withdrawal details, exact retention/DSAR/holds, production request budget and deployed infrastructure are explicitly gated; no test fabricates approval for them.
