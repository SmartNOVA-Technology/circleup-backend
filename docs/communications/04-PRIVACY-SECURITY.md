# Communications privacy, safety and security baseline

## Data separation and access
- `User`: identity, authentication, account status. `Profile`: name, avatar and user-facing presentation PII. Neither workspace roles nor staff roles live here. Workspace roles in `WorkspaceMember`; management staff entirely separate.
- DMs are private to two participants, not workspace-owned. Workspace chat belongs to its workspace; OWNERS/ADMINS may have workspace moderation privileges **only according to explicitly approved rules**, not access to DMs.
- Internal management access to reported content is purpose-bound, case-linked, minimum necessary and audited. SUPER_ADMIN has full platform-operational authority but cannot bypass security logs, legal holds or applicable privacy obligations.
- Private file objects are malware-scanned and encrypted in transit/at rest; signed download links short-lived, never published in analytics, logs or referer-bearing external pages. Disallow HTML/SVG/executable file content by default.
- DMs need block/report controls, rate limits, spam prevention, shared-workspace eligibility or explicit consent, anti-harassment review and data subject access/deletion processes.

## Retention and erasure
- **Unresolved legal/operational sign-off:** message and attachment retention windows, author edit/delete windows, backup expiry, dormant chats, reporting evidence preservation, and moderation exception handling. Do not choose a legally claimed statutory retention period by guesswork.
- Message deletion in UI is not equivalent to immediate irreversible destruction. Use tombstones, record purpose/time/actor, account deletion reconciliation, lifecycle jobs, immutable audit metadata with no sensitive bodies, and legal holds only as lawful and necessary.
- A blocked contact cannot initiate new chat traffic; the user's locally cached DM contents must follow logout/eviction rules; sensitive device push previews off by default.
- Copying files into a workspace doesn't alter private DM permissions: sharing the same attachment object across contexts requires a new authorized share record, not exposing its original object's URL.

## Abuse / moderation
- Reports reference precise messages, a reason, reporter and auditable moderator access. Support agents view limited case details, not general historical messages.
- Malware and virus scanning result cannot be set by clients. Verify content type using server-side inspection. Quarantine, reject and remove stored objects after defined policy.
- Throttle message sends, DM requests, upload bytes, repeated recipient invites, and WebSocket connections. Prevent cross-tenant IDOR, insecure direct file access and brute-force identifier enumeration.

## Regulatory checklist
Before launch verify Nigeria Data Protection Act compliance with qualified counsel or responsible data-protection lead, privacy notice lawful basis, retention, processor contracts, cross-border storage/transfers, DSARs, child-safety policy if applicable, breach response, support access and backup recovery. Not legal sign-off.
