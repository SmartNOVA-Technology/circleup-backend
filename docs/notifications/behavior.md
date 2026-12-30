# CU-BE-008 notification and delivery behavior

This ticket extends the existing Notification, NotificationPreference and OutboxEvent models. It does not introduce a push provider, communications features or frontend. Customer and staff identities remain separate.

## Inbox and preferences

Six customer operations: GET /api/v1/notifications, GET /notifications/unread-count, PATCH /notifications/:notificationId/read-state {read:boolean}, POST /notifications/read-all {}, and GET/PATCH /notification-preferences. All require a verified ACTIVE customer and live session, rechecked transactionally. Lists use the existing ascending UUID cursor and limit default 20 / maximum 100. Reads/updates always filter by the authenticated recipient; frontend user IDs are rejected. Management JWTs cannot access the customer inbox.

Responses expose notification ID, allowlisted event kind/category, workspace/resource IDs, fixed generic message, readAt, in-app deliveredAt and createdAt. They never serialize arbitrary stored safePayload, email address, requestMessage, reviewReason, provider errors, staff records or credential tokens. Unknown historical kinds get a generic presentation. Historical recipient-owned workspace references remain readable after departure, but disclose no private workspace content and grant no current workspace access. No-store and existing safe correlation/error envelopes apply.

Unread counts query the same visible rows as listing; no cached counter can drift. Read/unread and mark-all are idempotent and audited only on actual changes. Optional suppression and retirement hide records from both listing and counts without deleting history. Both critical and ordinary visible records can be marked read/unread; marking read does not disable future security events.

Categories are SECURITY (customer authentication/security), AUTHORIZATION (workspace/ownership plus assistance invitation/review-request events), and ACTIVITY (plan/task/other assistance activity). SECURITY/AUTHORIZATION bypass optional preferences and their audit evidence is never suppressed. The explicit current event vocabulary is in src/modules/notifications/policy.ts; email templates are independently restricted to SECURITY_NOTICE, WORKSPACE_NOTICE and ACTIVITY_NOTICE.

Allowed preferences: inAppActivity default true (preserves existing inbox creation), emailActivity default false (opt-in ordinary activity), emailReminders retains the existing true schema default. Changes affect future in-app records and eligibility of not-yet-sent emails, without deleting existing inbox history or recalling accepted messages. Existing pushReminders data is preserved but not exposed/used: mobile push is not implemented. No quiet hours, digest, marketing or retention period is invented. Product sign-off on optional-category defaults remains a deployment review item.

## Transactional publication and recipient state

Existing business transactions still create their in-app records atomically with audit/outbox. Notification.eventId links new records to their source event and has a unique (eventId,userId) key. Repeated publication to one recipient for the same source event upserts the same record. The row becomes available on transaction commit, so reading the inbox does not wait for email workers. deliveredAt describes durable in-app availability, never SMTP delivery. Suppressed activity is retained as inAppState SUPPRESSED.

The outbox worker expands committed source events into one durable EMAIL job per recipient notification, keyed notification:<notificationId>:EMAIL. It never recreates the in-app notification. Recipient emailState distinguishes PENDING, ACCEPTED, SUPPRESSED, DISABLED, DEAD, RETIRED, INELIGIBLE and legacy delivery. ACCEPTED means gateway HTTP acceptance only, not mailbox delivery. Delivery job/outcome state is not exposed as an unfiltered generic payload.

Source events without recipients remain valid completed audit/outbox events. Legacy notification/event relationships are not guessed from arbitrary JSON. Existing Notification rows keep eventId NULL, original read state/content, AVAILABLE in-app state and LEGACY email state; migration does not trigger a historical email blast. Previously processed source events remain COMPLETED.

Customer EMAIL_VERIFIED, LOGIN, REFRESH_REPLAY and PASSWORD_RESET now also persist token-free security inbox notices atomically. Credential-bearing verification/reset/invitation emails retain their original channel and security properties. The pre-existing PASSWORD_CHANGED email after reset is retained for compatibility; its new generic email job records LEGACY instead of sending a second password-change email. Other eligible token-free security notices may use the new channel after approved configuration.

## Outbox worker

Run npm run worker:notifications as a supervised independent compiled NestJS process alongside the existing assistance worker. Each poll attempts at most 100 jobs then sleeps five seconds. Pending jobs, availableAt, attempts and leases are persisted; no in-memory queue is the source of truth.

Claims use a short PostgreSQL transaction with FOR UPDATE SKIP LOCKED, a random lease token and 30-second lease. Delivery identity/content cannot be rewritten after insertion. Fanout and acknowledgments lock/check the current lease token, so stale owners cannot commit over a recovered lease. Database-only fanout is atomic; an expired lease is reclaimed after restart. SMTP/HTTPS calls occur outside database transactions, with a five-second gateway timeout. A pause exceeding the lease may produce a second network attempt; stable provider idempotency is required to deduplicate it.

Transient processing/timeout/429/5xx failures use persisted exponential delay: 1s × 2^(attempt-1), capped at 1h, plus 0–25% jitter. There are at most five automatic attempts per run; permanent errors or exhaustion become explicit DEAD jobs. A disabled gateway yields EMAIL_DISABLED/DISABLED without network calls and requires deliberate configuration/replay. Only allowlisted safe error codes are stored. A lease abandoned on the last attempt also becomes DEAD. Retry state survives process loss; a database failure before recording retry leaves an expiring lease for recovery.

No exactly-once external delivery guarantee is asserted. A gateway can accept before the process crashes/local acknowledgment fails. The same durable dedupe key is reused on retry and administrative replay, and tested adapters deduplicate provider-side acceptance. Provider idempotency storage scope, expiry, transport behavior and downstream mail delivery remain contractual limits. Enabling the adapter requires an explicitly confirmed idempotency contract; a boolean alone is not external evidence that a provider honors it.

## Email configuration and security

New ordinary-notification adapter is disabled by default. To enable it, supply approved NOTIFICATION_EMAIL_ENABLED=true, NOTIFICATION_EMAIL_IDEMPOTENCY_CONFIRMED=true, an HTTPS NOTIFICATION_EMAIL_WEBHOOK_URL (no URL credentials/query/fragment), and a secret of at least 32 characters in NOTIFICATION_EMAIL_WEBHOOK_SECRET. Do not reuse customer/staff signing or MFA keys. Configuration requires paired URL/secret and refuses activation without the idempotency flag. No provider was activated by this ticket.

Gateway contract: POST JSON {to,template,notificationId,eventKind}, bearer authorization and Idempotency-Key header. The gateway must authenticate, strictly allowlist templates/events, deduplicate the key across all replicas and the reviewed replay window, and return 2xx only after durable acceptance. Requests disallow redirects, use a five-second timeout, and discard response bodies; provider text, URLs, emails, credentials and arbitrary errors never enter operational logs or outbox error fields. Current normalized verified recipient email is resolved from User at send time, not copied into the general outbox. Templates must remain generic and render approved friendly rejection wording when appropriate; no private task/message text is supplied.

External adapter tests intercept requests; no real gateway/SMTP delivery or delivery webhook confirmation was performed. See credential-delivery-gate.md before changing existing credential-bearing transports.

## Assistance integration

The original 24-hour acceptance deadline, hour-20 reminder marker, decision locks and finality guards remain. Newly written reminder/final notifications have the same transactional uniqueness as other events. Before delayed email for a pending-review reminder, the worker rechecks that the assistance request is still PENDING_APPROVAL, not past deadline, and has active task/plan/workspace lifecycle. Rejected/resolved/expired-context reminders are suppressed. Historical reminders already committed in the inbox remain historical evidence; they are not newly generated after rejection and cannot be recalled from already accepted mail. Final decision rows are not duplicated by delivery retries.

## Operations, replay and retention

SUPER_ADMIN-only management routes are GET /api/v1/management/delivery/health, POST /management/delivery/outbox/:id/replay and POST /management/delivery/notifications/:id/retire. They require genuine current staff sessions, MFA-enrolled/verified active staff state, dedicated permissions and transactional rechecks. Other staff roles receive audited permission denials; customer OWNER/ADMIN has no operational authority. Worker start/stop/configuration has no public endpoint.

Health returns only pending/retry/processing/dead/overdue counts, with an audit event for access. Overdue is an operational observation (>60 seconds past availability or expired lease), not a business SLA or retention policy. Query selected DEAD IDs through approved operational database access using id/status/attempts/lastErrorCode/availableAt only; do not dump payloads or recipient data.

Replay is allowed only for DEAD events, with an uppercase operational purposeCode. It locks the selected job, resets attempts/availability, increments replayCount, retains the same dedupe key and atomically audits the staff intervention. Completed jobs cannot be replayed; retired recipients cannot be revived. Concurrent replay has one winner. Fix provider/configuration problems and verify acceptance/idempotency history before selecting a replay, particularly after uncertain acknowledgment. Never bulk clear state, mutate payloads or replace keys to force a resend.

Retirement is an explicit per-record soft-visibility hook, requiring staff authority, approved purpose and audit; active legal holds block it. It is not a blanket retention policy or physical erasure. Retired notifications leave the inbox and future unstarted email is suppressed, while records/outbox/audit remain. Already in-flight/accepted delivery cannot be recalled. No automatic TTL/purge, legal duration, quiet-hour policy or broad administrative content browsing was added. Retention/erasure/hold scope and approval procedures remain production gates.

## CU-BE-010 chat integration

Chat creates transactional safe-ID outbox events for authenticated per-recipient realtime invalidation. Policy changes additionally create mandatory AUTHORIZATION in-app disclosures for current members. All CHAT external email is suppressed at dispatch; ordinary message activity does not silently opt into email/push. Delayed socket dispatch rechecks current session, membership, lifecycle and epoch visibility. See ../chat/cu-be-010.md for replay, coordination and privacy limits.

## CU-BE-011 private DM integration

DM safe-ID transactional outbox events feed authorized request/conversation streams and explicit inbox/unread APIs. Generic notification-inbox recipients/mention/mute defaults remain unapproved, so no such audience is invented. All queued DM email is suppressed at dispatch; no push/provider is enabled. Request events disclose only own eligible status metadata, never pre-consent content. Delayed conversation delivery rechecks both accounts, actor session, consent, participant bindings and blocks. Hide/read invalidations are actor-only, reports are not broadcast. See ../direct-messages/implementation.md.
