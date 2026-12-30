# CU-BE-014A.2-01 — Implementation and disposable verification

2026-11-07. Scope: the owner's complete implementation authorization for Lifecycle Compatibility Foundations v1.0. This report supersedes the prior design-only readiness status for this slice, without approving later lifecycle execution or any outstanding Q/R recommendation. [Contract](CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md), [decision register](CU-BE-014-DECISION-REGISTER.md), [release gates](../governance/BACKEND-EXIT-GATES.md).

## Implemented schema and preservation

There remain **56 models**. The repository now contains **14 versioned migrations**. New migration `20261107000100_lifecycle_compatibility_foundation` has SHA-256:

`b281202de093089de88721aee2d1180a305b20cc9e6ee8a2ff88a131826a696b`

Its SQL exactly matches the authorized contract: User.lifecycleVersion integer NOT NULL DEFAULT 0, User.authorizationGeneration bigint NOT NULL DEFAULT 0, Workspace.authorizationGeneration bigint NOT NULL DEFAULT 0; validated, nondeferrable `a201_user_foundation_zero` and `a201_workspace_foundation_zero` CHECKs require stored zero. No model, enum label, index, FK, function, trigger or privilege is added. No UPDATE/backfill or historical timestamp rewrite occurs. All thirteen historical migration SQL files match the operation's preimplementation SHA-256 capture. Locked rules, A.1 contract/implementation, package manifests and lockfile remain unchanged.

Only independently owned disposable PostgreSQL **17.7** was used: pinned existing image, fresh labelled volume, random loopback port, unique test database per suite. No original recovery volume was mounted; no connection to the configured `circleup` database was made. Its last accepted baseline remains thirteen applied migrations and recovered cluster `7700377417857826854`; this report makes no fresh live identity/availability claim. Recovery archives and prior reports were preserved. No configured database migration, fixture, reset, restore or feature activation occurred.

Fresh deployments and a nonempty thirteen-to-fourteen upgrade passed. The upgrade compares all original-column application row fingerprints (including historical timestamps), every original migration-history row, existing column definitions/defaults, constraints, functions, enabled triggers, indexes, relation ownership/ACL/RLS, enums, schema ACL and extensions. Exactly the three columns and two validated CHECKs are added. Historical migrations remain checksum-matched, supported Prisma drift is empty, status is current and repeated deploy has no pending migrations. Prisma schema drift does not itself inspect SQL guards; independent catalog comparisons and negative writes do.

Raw writes reject negative/nonzero/NULL stored counters. PostgreSQL first casts numeric input to the integer column type: a fractional value casting to zero is valid zero; one casting to a nonzero integer is rejected. Tests assert actual stored-value semantics rather than inventing lexical restrictions. Prisma 7.10.1 adapter reads explicit Int/BigInt zeros correctly. Default Prisma projections omit all three fields; explicit internal selection remains possible. The schema and field-level PII inventory are regenerated; relations and ERD are unchanged. These linkable internal fields grant neither identity proof nor legal retention authority.

## Evaluators, integration and rollout

`lifecycle-policy.ts` implements typed ACCOUNT and WORKSPACE namespaces, strict source/capability/counter validation, active verified customer/session binding, explicit operation/state allowlists and internal safe projections. Equal zero strings never substitute for matching entity IDs or namespaces. Missing/null/malformed/nonzero values, unknown states, contradictory terminal/receipt indicators and invalid sessions deny. BigInt values must be native `0n` at the SQL boundary and canonical decimal `"0"` internally; there is no Number coercion.

`lifecycle-compatibility.ts` provides transaction-local readers, strict catalog admission and capture/recheck. It recognizes exact public table names, User/Workspace column names, critical identity/state native types/nullability, supported enum labels and exact new field/default/CHECK metadata. Unsupported extensions refuse service with the existing generic unavailable error. It does not query nonexistent proposed receipt tables or infer zero from absent fields. Full original guard preservation is independently verified during migration testing; runtime capability admission is not a complete arbitrary-DDL tamper detector.

The only flag is `LIFECYCLE_COMPATIBILITY_READS_ENABLED`, default **false**, accepting literal environment `true`/`false`. False omits metadata captures and uses existing eligible paths only after strict foundation-schema admission; a no-capture old job is never described as generation-verified. True enables current metadata reads and rechecks. Unsupported schema fails closed in both modes. The explicit legacy inspector can classify schema thirteen only when called for inspection with `requireFoundation=false`; it never grants application admission or supplies invented counters.

**Schema-first rollout is mandatory.** An actual disposable compatibility probe found that Prisma 7.10.1's new generated client includes defaulted columns in INSERT even with omitted result fields. Accordingly the new application deliberately refuses schema thirteen at startup with either flag. Do not start it against the currently configured thirteen-migration database. Old binaries/old-column SQL can continue against the additive schema fourteen; their inserts receive zero defaults. Deployment of migration fourteen requires a separate approved target inspection, fresh private backup, actual restoration/comparison, rehearsal and conditional local deployment. This ticket grants none of that configured-target access.

The shared actor gate retains existing User locking and live-session validation; workspace scope retains advisory/row locks, membership, OWNER/role, PERSONAL and existing archive/delete/restore behavior. Known archived reads and ordinary authorized restoration remain available; unknown states are never active/restorable. Identity reads/updates now revalidate the actor within their own transaction. Customer authentication checks remain purpose-specific: registration/verification/reset do not become lifecycle operations. Sorted DM participant locks remain, and accepted DMs gain no dependency on continued workspace membership. Staff authentication/MFA and narrow case permissions remain independent.

Assistance captures/rechecks requester/helper/workspace metadata before its existing timed decision; current eligibility, writable task/plan/parent and deadlines remain enforced by existing locked validation. Scan claim/finish/reconcile reads supported uploader/context metadata, preserving lease/file checks and legitimate trusted bookkeeping for inactive uploaders; it introduces no ACTIVE-uploader requirement, quota release or new download right. Outbox preparation captures/rechecks recipient metadata before existing eligibility/template/lease rules; recipient-owned historical notifications are not newly gated on workspace membership. Existing real-time subscribe/recovery/poll/delivery and file per-chunk authorization retain current actor/parent/participant checks through shared helpers. No new event, URL grant, revocation, cleanup or provider publication is introduced.

Zero-only generations are compatibility metadata, **not full historical revocation or external-send fencing**. Existing lease checks and eligibility rules remain the publication controls. Future state writers require separately reviewed counters/receipts, old-process draining, external-send/recovery fencing and capacity decisions. Current synthetic success does not close those gates.

## Coverage and actual commands

Final executed validation results are recorded below. All tests run with an explicitly overridden operation-owned PostgreSQL URL; no write-heavy fixture targets the configured database. Full commands are unrestricted `npm run test:all`, not filtered equivalents. The existing 508 cases remain included; additions cover evaluator/schema failures, fresh/nonempty upgrade, raw writes, Prisma/projection handling, inactive authorization, archive/delete/restore, transaction/concurrent session revocation, legacy admission/old writers and worker publication refusal. No assertion/SQL guard is disabled, test timeout widened or clock changed.

The new worker negative tests exercise actual scan-finish/outbox-prepare methods with malformed capability catalog responses and assert no job/file/quota/delivery-state write or external send. Existing PostgreSQL suites additionally run real scan leases, authorization/streaming, assistance races, notifications and Socket.IO with compatibility reads enabled. Inactive trusted scan metadata is deliberately distinguished from ordinary customer access.

### Preserved attempts and corrections

The six initially failed focused phases had these actual outcomes; later successful runs do not erase them:

| Focused attempt                           | Actual execution before correction                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| BigInt test-title initialization          | Zero cases initialized; suite-load failure                                                                           |
| Upgrade fingerprint projection            | Migration preservation phase failed before PostgreSQL test cases ran                                                 |
| Missing literal Workspace.kind signature  | Suite startup failed; 28 cases skipped by Vitest because setup failed                                                |
| Late-import feature configuration         | 27 passed, one failed capture case                                                                                   |
| Post-fixture preservation comparison      | 28 cases passed, then the phase failed by incorrectly comparing post-test fixture data with the pre-upgrade baseline |
| New Prisma client against schema thirteen | 31 passed, one failed unsupported legacy-write assumption                                                            |

Private operation logs preserve failed/incomplete focused attempts rather than replacing them with the final pass:

- BigInt used in a `%j` test title prevented test initialization; changed the label formatter, not behavior assertions.
- Upgrade comparison initially included migration-history rows in the application-data comparison; separated original history-prefix preservation from application-row fingerprints.
- The literal Workspace signature omitted existing `kind`; corrected its exact expected list, without relaxing admission.
- A test assigned its feature flag after import-time configuration initialization; moved test environment setup before suite import.
- Upgrade verification was repeated after tests had legitimately added fixtures; moved preservation verification to immediately after migration while keeping repeated-deployment checks.
- The real new-client/schema-thirteen write incompatibility led to strict schema-first startup refusal, described above. No schema-thirteen application-write compatibility is claimed.
- The first read-enabled unrestricted attempt stopped in the retry-boundary test: its global transaction mock injected P2034 into the new preceding authentication read instead of PlanTaskAccess. The fixture now identifies the existing bounded retry transaction options, preserving HTTP 201, exactly two recovery attempts and exactly three exhaustion attempts. The focused read-enabled plan/task suite passed all 28 cases afterward. No application retry change or timeout increase was made. That stopped run executed 246 passes and one failure before stopping; later suites were unrun, not skipped tests.

A subsequent read-enabled unrestricted attempt ran **493 passes / four moderation failures** before stopping; timestamp/privacy/foundation suites were not reached. Newly created synthetic staff sessions/factors used Node time, while moderation checks MFA/factor timestamps against PostgreSQL time without tolerance. Forty read-only latency-bracketed samples on the owned instance had monotonic round-trip times **1.374–6.964 ms**; Node-minus-database lower bounds ranged **−5.916 to +0.183 ms**, upper bounds **+1.066 to +4.627 ms**. These are interval measurements, not precise drift estimates: query latency and Date's millisecond quantization remain. They establish a current cross-clock fixture risk, not the cause of prior 42-second skew or 13,915 ms delay. The valid staff fixture now obtains `date_trunc('milliseconds', clock_timestamp())` from the disposable database for verification/factor/session timestamps and expiry anchoring. Explicit future-MFA rejection, missing-factor and revoked-session assertions remain intact. No production auth/MFA timing rule, tolerance, system clock or Docker setting changes. The original failure log is retained.

The first unrestricted run passed **615/615**, zero failed/skipped (75 then-current new units + 32 PostgreSQL cases + original 508). Focused hardening then passed **77 units + 32 PostgreSQL cases**. Four further worker publication-refusal units passed, bringing the new unit count to **81**. Two additional missing-DM-peer HTTP cases bring the final foundation PostgreSQL suite to **34**; they preserve ordinary 404 and idempotent unblock 204 behavior. The new nonexistent-peer unblock test first demonstrated HTTP 503 against the pre-correction build (the otherwise complete run passed 622 cases and failed this one, with zero skipped). After the source correction and rebuild, the focused/final results below apply. Peer metadata is checked only after existing eligibility rejection, and only for an existing locked peer on control-only paths; missing metadata for an existing subject still fails closed. Final unrestricted runs and tooling totals are listed in the final evidence section; earlier runs are not represented as runs of later additions.

## Remaining gates and recommendation

No CLOSED/DISSOLVED/PERSONAL_RETIRED state, execution/proof/cancel/receipt API or worker, generation increment, new session-revocation cause, staff privacy authority, export, legal hold, retention/purge, provider or frontend is implemented or activated. A.1 synthetic intake remains separately gated and default-disabled. Public contracts must remain byte-identical.

B-01–B-10 and every locked task/chat/DM/file/identity rule remain authoritative. Q-01/02/03/05/06/07/09 and R-01–R-04 remain recommendations for owner approval; C-01–C-08, Q-04/08/11/12/13/14 remain open. Production legal purpose/notice/retention, proof and staff thresholds, least privilege, runtime/migration role separation, secrets/KMS, backup/WAL/provider-copy suppression and recovery, external providers, monitoring/capacity/proxy and consumer E2E remain release blockers. Local owner-role tests do not prove production privilege separation.

A.2-01 is for development review only. Review the final evidence before separately authorizing controlled migration fourteen. Do not begin A.2-02 or real lifecycle execution on the strength of this ticket.

## Route and internal-path inventory

All 160 registrations (158 business plus two health aliases) are listed below by unchanged operation ID. This is an integration/contract inventory, not a claim that every route's body was edited. Shared authorization helpers cover domain paths; health and independent staff-auth routes are deliberately unchanged. Existing [controller/internal-path inventory](CU-BE-014A.2-DECISIONS-AND-TESTS.md) supplies source mapping; its broader execution proposals are not part of this implementation.

| Domain                           | Registrations | Compatibility integration / unchanged boundary                                                                                                      |
| -------------------------------- | ------------: | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health                           |             2 | Unchanged public liveness; database startup admission is internal.                                                                                  |
| Customer authentication          |             9 | Purpose-specific auth eligibility and User locks; protected authentication additionally evaluates metadata. No reactivation or new revocation.      |
| Customer identity                |             3 | CustomerGuard plus transactional WorkspaceAccess.actor on self/profile reads and update.                                                            |
| Customer workspaces              |            14 | WorkspaceAccess.actor/scope, list positive parent allowlist and compatibility reads; existing membership/OWNER/transfer rules.                      |
| Customer plans                   |             8 | PlanTaskAccess.run/background → WorkspaceAccess actor/scope; original plan/archive/version rules.                                                   |
| Customer tasks                   |             9 | Same shared actor/parent gate; original assignment/completion/collaborator rules and BR-MEMBER-001.                                                 |
| Customer workspace invitations   |             5 | Original actor/scope and recipient admissions through shared workspace helpers; no bearer change.                                                   |
| Task volunteering and assistance |             9 | PlanTaskAccess plus requester/helper/workspace capture/recheck in timed decision; existing eligibility/deadlines.                                   |
| Customer notifications           |             6 | Shared actor revalidation; recipient historical access unchanged. No parent membership requirement invented.                                        |
| Management delivery operations   |             3 | Independent staff MFA/permissions unchanged; no privacy capability.                                                                                 |
| Management authentication        |            14 | Independent credentials/sessions/MFA unchanged; no customer generation substituted.                                                                 |
| Staff invitations                |             3 | Independent staff authorization unchanged.                                                                                                          |
| Management identity              |             1 | Independent staff identity unchanged.                                                                                                               |
| Workspace chat                   |            16 | ChatService → PlanTaskAccess → WorkspaceAccess; existing epoch/admission/history/reply/edit/reaction/read checks; gateway/replay uses same service. |
| Private direct messages          |            24 | Actor gate plus sorted participant compatibility reads; consent/blocking/current eligibility unchanged; departure continuation preserved.           |
| Secure files                     |            11 | Shared account and exact task/chat/DM context; existing stream per-chunk reauthorization; scan metadata/lease checks. No public metadata.           |
| Task discussions                 |             6 | PlanTaskAccess actor/parent plus existing task/discussion version/window authorization.                                                             |
| Management moderation            |            10 | Independent MFA/case permission; availableContext positive workspace allowlist and source-specific participant metadata.                            |
| Moderation appeals               |             3 | Existing author/reporter scope and case-context availability; no wider staff or peer PII access.                                                    |
| Customer privacy review intake   |             4 | Existing synthetic-only gate and WorkspaceAccess.actor; A.1 records/status/contracts unchanged.                                                     |

### Health

`get_health`, `get_api_v1_health`.

### Customer authentication

`post_api_v1_auth_register`, `post_api_v1_auth_verify_email`, `post_api_v1_auth_resend_verification`, `post_api_v1_auth_login`, `post_api_v1_auth_refresh`, `post_api_v1_auth_logout`, `post_api_v1_auth_logout_all`, `post_api_v1_auth_forgot_password`, `post_api_v1_auth_reset_password`.

### Customer identity

`get_api_v1_me`, `get_api_v1_me_profile`, `patch_api_v1_me_profile`.

### Customer workspaces

`get_api_v1_workspaces`, `post_api_v1_workspaces`, `get_api_v1_workspaces_by_workspaceId`, `patch_api_v1_workspaces_by_workspaceId`, `delete_api_v1_workspaces_by_workspaceId`, `post_api_v1_workspaces_by_workspaceId_archive`, `post_api_v1_workspaces_by_workspaceId_restore`, `get_api_v1_workspaces_by_workspaceId_members`, `patch_api_v1_workspaces_by_workspaceId_members_by_memberId`, `delete_api_v1_workspaces_by_workspaceId_members_by_memberId`, `post_api_v1_workspaces_by_workspaceId_leave`, `post_api_v1_workspaces_by_workspaceId_ownership_transfers`, `post_api_v1_workspaces_by_workspaceId_ownership_transfers_by_transferId_accept`, `delete_api_v1_workspaces_by_workspaceId_ownership_transfers_by_transferId`.

### Customer plans

`post_api_v1_workspaces_by_workspaceId_plans`, `get_api_v1_workspaces_by_workspaceId_plans`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId`, `patch_api_v1_workspaces_by_workspaceId_plans_by_planId`, `delete_api_v1_workspaces_by_workspaceId_plans_by_planId`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_archive`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_restore`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_progress`.

### Customer tasks

`post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId`, `patch_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId`, `delete_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId`, `patch_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assignment`, `patch_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_status`, `patch_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_collaborators`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_restore`.

### Customer workspace invitations

`post_api_v1_workspaces_by_workspaceId_invitations`, `get_api_v1_workspaces_by_workspaceId_invitations`, `delete_api_v1_workspaces_by_workspaceId_invitations_by_invitationId`, `post_api_v1_workspaces_invitations_inspect`, `post_api_v1_workspaces_invitations_accept`.

### Task volunteering and assistance

`post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_claim`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance_by_requestId`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance_by_requestId_accept`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance_by_requestId_decline`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance_by_requestId_approve`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance_by_requestId_reject`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_assistance_by_requestId_cancel`.

### Customer notifications

`get_api_v1_notifications`, `get_api_v1_notifications_unread_count`, `post_api_v1_notifications_read_all`, `patch_api_v1_notifications_by_notificationId_read_state`, `get_api_v1_notification_preferences`, `patch_api_v1_notification_preferences`.

### Management delivery operations

`get_api_v1_management_delivery_health`, `post_api_v1_management_delivery_outbox_by_id_replay`, `post_api_v1_management_delivery_notifications_by_id_retire`.

### Management authentication

`post_api_v1_management_auth_login`, `post_api_v1_management_auth_first_login_password`, `post_api_v1_management_auth_first_login_email_request`, `post_api_v1_management_auth_first_login_email_verify`, `post_api_v1_management_auth_first_login_mfa_enroll`, `post_api_v1_management_auth_first_login_mfa_confirm`, `post_api_v1_management_auth_mfa_verify`, `post_api_v1_management_auth_mfa_recover`, `post_api_v1_management_auth_mfa_recovery_codes`, `post_api_v1_management_auth_refresh`, `post_api_v1_management_auth_logout`, `post_api_v1_management_auth_logout_all`, `get_api_v1_management_auth_me`, `post_api_v1_management_auth_onboarding_accept`.

### Staff invitations

`post_api_v1_management_staff_invitations`, `get_api_v1_management_staff_invitations`, `delete_api_v1_management_staff_invitations_by_id`.

### Management identity

`get_api_v1_management_me`.

### Workspace chat

`get_api_v1_workspaces_by_workspaceId_chat`, `get_api_v1_workspaces_by_workspaceId_chat_policy`, `patch_api_v1_workspaces_by_workspaceId_chat_policy`, `get_api_v1_workspaces_by_workspaceId_chat_messages`, `post_api_v1_workspaces_by_workspaceId_chat_messages`, `get_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId`, `patch_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId`, `delete_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId`, `get_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId_reactions`, `put_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId_reactions`, `delete_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId_reactions`, `get_api_v1_workspaces_by_workspaceId_chat_read`, `post_api_v1_workspaces_by_workspaceId_chat_read`, `post_api_v1_workspaces_by_workspaceId_chat_messages_by_messageId_reports`, `get_api_v1_workspaces_by_workspaceId_chat_reports_by_reportId`, `post_api_v1_workspaces_by_workspaceId_chat_reports_by_reportId_decisions`.

### Private direct messages

`post_api_v1_dm_requests`, `get_api_v1_dm_requests`, `get_api_v1_dm_requests_by_requestId`, `post_api_v1_dm_requests_by_requestId_accept`, `post_api_v1_dm_requests_by_requestId_decline`, `post_api_v1_dm_requests_by_requestId_cancel`, `get_api_v1_dm_conversations`, `get_api_v1_dm_conversations_by_conversationId`, `post_api_v1_dm_conversations_by_conversationId_hide`, `post_api_v1_dm_conversations_by_conversationId_unhide`, `get_api_v1_dm_conversations_by_conversationId_messages`, `post_api_v1_dm_conversations_by_conversationId_messages`, `get_api_v1_dm_conversations_by_conversationId_messages_by_messageId`, `patch_api_v1_dm_conversations_by_conversationId_messages_by_messageId`, `delete_api_v1_dm_conversations_by_conversationId_messages_by_messageId`, `get_api_v1_dm_conversations_by_conversationId_messages_by_messageId_reactions`, `put_api_v1_dm_conversations_by_conversationId_messages_by_messageId_reactions`, `delete_api_v1_dm_conversations_by_conversationId_messages_by_messageId_reactions`, `get_api_v1_dm_conversations_by_conversationId_read`, `post_api_v1_dm_conversations_by_conversationId_read`, `post_api_v1_dm_conversations_by_conversationId_messages_by_messageId_reports`, `get_api_v1_dm_blocks`, `post_api_v1_dm_blocks`, `delete_api_v1_dm_blocks_by_userId`.

### Secure files

`get_api_v1_files_quota`, `post_api_v1_files_upload_intents`, `get_api_v1_files_by_fileId`, `delete_api_v1_files_by_fileId`, `put_api_v1_files_by_fileId_content`, `get_api_v1_files_by_fileId_content`, `post_api_v1_files_by_fileId_complete`, `post_api_v1_files_by_fileId_bind`, `post_api_v1_files_by_fileId_restore`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_resources`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_resources_by_fileId`.

### Task discussions

`get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_comments`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_comments`, `get_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_comments_by_commentId`, `patch_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_comments_by_commentId`, `delete_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_comments_by_commentId`, `post_api_v1_workspaces_by_workspaceId_plans_by_planId_tasks_by_taskId_comments_by_commentId_reports`.

### Management moderation

`get_api_v1_management_moderation_cases`, `get_api_v1_management_moderation_metrics`, `get_api_v1_management_moderation_cases_by_caseId`, `post_api_v1_management_moderation_cases_intake`, `post_api_v1_management_moderation_cases_by_caseId_evidence`, `post_api_v1_management_moderation_cases_by_caseId_escalations`, `post_api_v1_management_moderation_cases_by_caseId_decisions`, `post_api_v1_management_moderation_cases_by_caseId_appeals_by_appealId_assignment`, `post_api_v1_management_moderation_cases_by_caseId_appeals_by_appealId_evidence`, `post_api_v1_management_moderation_cases_by_caseId_appeals_by_appealId_decisions`.

### Moderation appeals

`get_api_v1_moderation_cases`, `get_api_v1_moderation_cases_by_caseId`, `post_api_v1_moderation_cases_by_caseId_appeals`.

### Customer privacy review intake

`post_api_v1_me_privacy_requests`, `get_api_v1_me_privacy_requests`, `get_api_v1_me_privacy_requests_by_requestId`, `get_api_v1_me_privacy_dependencies`.

## Exact operation change inventory

Compared against the operation-start content checksums, rather than the already dirty Git baseline. `.env.example` adds only the documented false compatibility flag. Generated client/build outputs and private ignored local orchestration/evidence are not tracked deliverables. The ERD was regenerated and is byte-unchanged because there are no relationship changes.

- `.env.example`
- `README.md`
- `docs/database/integrity.md`
- `docs/database/migrations.md`
- `docs/database/pii-register.md`
- `docs/database/schema.md`
- `docs/governance/BACKEND-EXIT-GATES.md`
- `docs/privacy/CU-BE-014-DECISION-REGISTER.md`
- `docs/privacy/CU-BE-014A.2-01-IMPLEMENTATION-SPEC.md`
- `docs/privacy/cu-be-014a201-completion.md`
- `prisma/migrations/20261107000100_lifecycle_compatibility_foundation/migration.sql`
- `prisma/schema.prisma`
- `scripts/database/foundation-upgrade.mjs`
- `scripts/database/generate-docs.mjs`
- `scripts/database/run-all-tests.mjs`
- `scripts/database/run-domain-tests.mjs`
- `src/config/environment.ts`
- `src/database/database.module.ts`
- `src/database/lifecycle-compatibility.ts`
- `src/database/lifecycle-policy.ts`
- `src/database/lifecycle-signature.ts`
- `src/modules/attachments/scan.worker.ts`
- `src/modules/customer-auth/customer-auth.service.ts`
- `src/modules/direct-messages/dm.service.ts`
- `src/modules/identity/identity.controller.ts`
- `src/modules/identity/identity.module.ts`
- `src/modules/identity/identity.service.ts`
- `src/modules/moderation/moderation.service.ts`
- `src/modules/moderation/source.ts`
- `src/modules/notifications/outbox.worker.ts`
- `src/modules/plans/access.ts`
- `src/modules/volunteering/assistance.service.ts`
- `src/modules/workspaces/access.ts`
- `src/modules/workspaces/workspaces.service.ts`
- `test/files.e2e.test.js`
- `test/lifecycle.e2e.test.js`
- `test/lifecycle.unit.test.js`
- `test/moderation.e2e.test.js`
- `test/notifications.e2e.test.js`
- `test/plans-tasks.e2e.test.js`
- `test/privacy-review.e2e.test.js`
- `test/timestamps.e2e.test.js`

## Dependency/security review

Fresh `npm audit --json`: **nine moderate, zero high/critical** development-tooling package findings. Production-only `npm audit --omit=dev --json`: **zero vulnerabilities**. These are package entries in the advisory graph, not nine distinct root advisories. Historical ten-entry and later nine-entry evidence remains unchanged. The current root finding is minimatch's potential denial of service through globparts amplification (`GHSA-g3hv-75wg-m249`, reported range >=7.0.0 <11.0.1). Treat repository patterns/input and development/CI lint processing as an availability exposure; production-only absence does not waive supply-chain or CI risk.

| Affected package                     | Audit severity | Reported fix feasibility                                            |
| ------------------------------------ | -------------- | ------------------------------------------------------------------- |
| minimatch                            | moderate       | Audit proposes ESLint 9.39.5, flagged as a major graph change       |
| eslint                               | moderate       | Direct development dependency; audit proposes 9.39.5, flagged major |
| @eslint/config-array                 | moderate       | Transitive; fix available through reviewed lint graph resolution    |
| typescript-eslint                    | moderate       | Direct development dependency; audit proposes 8.36.0, flagged major |
| @typescript-eslint/parser            | moderate       | Audit proposes typescript-eslint 8.36.0, flagged major              |
| @typescript-eslint/typescript-estree | moderate       | Same reviewed parent graph change                                   |
| @typescript-eslint/utils             | moderate       | Same reviewed parent graph change                                   |
| @typescript-eslint/eslint-plugin     | moderate       | Transitive; fix available through reviewed lint graph resolution    |
| @typescript-eslint/type-utils        | moderate       | Transitive; fix available through reviewed lint graph resolution    |

These are audit suggestions, not validated compatible upgrades. No force update, override, downgrade or package/lockfile change is performed. A separate dependency remediation ticket must resolve the entire pinned tooling graph and rerun lint/build/contracts/tests; no speculative update is included here. No new runtime dependency, external provider, runtime secret, staff grant or customer privacy-processing authority is introduced.

## Acceptance group mapping

| Contract group | Executable evidence                                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-PG-01        | `foundation-upgrade.mjs`, `run-domain-tests.mjs --foundation`: actual nonempty 13→14 catalog/data/history/security comparison; every full domain runner deploys versions, status, supported drift and no-op                                 |
| F-PG-02        | `lifecycle.e2e.test.js`: defaults, nine invalid raw writes, stored integer-cast semantics, native Prisma Int/BigInt, internal projection and zero-mutation snapshots                                                                        |
| F-PG-03        | Original auth/workspace/plans/assistance/domain suites, plus explicit archived/deleted/restored behavior and old-column SQL writers with zero defaults                                                                                      |
| F-EVAL-01      | `lifecycle.unit.test.js`: all known/ineligible/unknown account/workspace states, operation matrix, malformed counters/identities/namespaces/capabilities, schema metadata, sessions and safe projections                                    |
| F-HTTP-01      | Original HTTP suites under reads enabled plus new inactive self-access, transactional identity/session revocation, concurrent actor-lock and workspace lifecycle checks                                                                     |
| F-HTTP-02      | Full canonical contract generation/route registration checks and byte hashes, four unregistered lifecycle-path probes, omitted new fields and unchanged A.1/management boundaries                                                           |
| F-WORK-01      | New capture/recheck identity and no-mutation PostgreSQL checks, inactive trusted metadata classification and four actual worker-method capability refusal units; original real assistance/outbox/scan lease/race suites under reads enabled |
| F-STREAM-01    | Original secure-file download/chunk/removal authorization and real chat/DM Socket.IO subscribe/recovery/poll/revocation suites, all retained and executed with reads enabled; shared file-context probe in foundation suite                 |
| F-ROLL-01      | Real legacy-thirteen startup refusal with both flags, valid old SQL, additive upgraded writer coexistence; feature-off uncaptured jobs, feature-on strict catalog admission and unknown extension/metadata rejection                        |

No schema/clock/trigger bypass is used to manufacture future terminal-state fixtures. Unsupported capabilities are injected at the internal reader boundary for refusal tests, while actual PostgreSQL tests independently enforce all real zero-only writes and historical guards.

## Final validation evidence

The following commands executed successfully against the operation-owned environment (or as database-free static checks). No configured target URL was used for migration or test commands.

| Check                                                           | Actual outcome                                                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run prisma:format`                                         | PASS; authorized schema remains exactly three scalar additions                                                                      |
| `npm run prisma:validate`                                       | PASS                                                                                                                                |
| `npm run prisma:generate`                                       | PASS; generated client **7.10.1**, existing PostgreSQL adapter                                                                      |
| Disposable migrate deploy/status/supported diff/redeploy        | PASS; fourteen versions, current status, empty supported drift, no pending migrations on repeat                                     |
| Nonempty 13→14 upgrade/catalog/data/history verification        | PASS; original rows and guard/security catalogs unchanged, exact additive columns/CHECKs                                            |
| Final focused unit / PostgreSQL foundation runs                 | **81/81** and **34/34**, zero failed/skipped                                                                                        |
| Read-enabled focused plans/tasks / moderation                   | **28/28** and **54/54**, zero failed/skipped                                                                                        |
| Final unrestricted `npm run test:all`, compatibility reads true | **623/623 passed, zero failed, zero skipped**; includes every original 508 plus 115 new foundation cases                            |
| `npm run typecheck` / `npm run build`                           | PASS                                                                                                                                |
| `npm run lint` / `npm run format:check`                         | PASS                                                                                                                                |
| `npm run openapi:generate` / `npm run openapi:validate`         | PASS; **158 business + 2 liveness** verified against actual Express registrations                                                   |
| `npm run socket:validate`                                       | PASS                                                                                                                                |
| Public contract byte hashes                                     | **26/26 unchanged** after regeneration; no new response DTO, operation or socket event                                              |
| Protected historical SQL/contracts/config/rules/A.1 checksums   | **45/45 unchanged** against operation-start capture                                                                                 |
| Changed-document local links                                    | **170/170** resolved at static verification                                                                                         |
| `npm audit --json` / `npm audit --omit=dev --json`              | Nine moderate development-tooling package entries / zero production vulnerabilities; detailed findings above, no dependency changes |
| `git diff --check`                                              | PASS                                                                                                                                |

Audit's nonzero exit status is the expected findings result, not a clean security pass. Production privilege separation, provider/live delivery, real lifecycle/retention/legal processing, controlled configured deployment and consumer/frontends are not executed and remain gated; they are not counted as passing runtime tests. Historical stopped runs above remain preserved separately. The final unrestricted run completed successfully. Recommend acceptance for bounded A.2-01 development review; configured deployment and every later execution milestone require separate authorization.

### Resource closure

After the final successful run and static verification, ownership labels and the sole volume mount were rechecked. Only this operation's disposable PostgreSQL container and volume were stopped/removed. Private command/failure/checksum evidence remains outside Git with restrictive permissions. The original recovered service, volume, networking, authentication, backups and configured database were not changed. Final source inventory: **42 operation-changed deliverable paths**, **56 models / 517 scalar or enum fields / fourteen migration files**. No subsequent milestone was started.
