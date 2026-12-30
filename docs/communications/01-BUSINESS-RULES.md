# CircleUp communications — MVP 1.0 business rules

## Explicitly approved scope
- **BR-CHAT-001:** One private workspace chat per active GROUP or BUSINESS workspace. Personal workspace does not require a group chat. Existing workspace rules persist.
- **BR-CHAT-002 [NEW APPROVED]:** Workspace chat permits file attachments (images, PDFs and explicitly supported documents) with private storage, safe preview/download and sender attribution.
- **BR-DM-001 [NEW APPROVED]:** Private person-to-person DMs for eligible customer users; not visible to workspace OWNERS merely through workspace membership.
- **BR-CALL-001 [NEW APPROVED]:** Voice and video calls belong to **v1.1**, not MVP 1.0. No calling routes, permissions or UI should masquerade as working in v1.0.

## Workspace chat
- Only verified active customers with ACTIVE membership in an ACTIVE workspace may participate. All messages and file metadata stay scoped to one workspace. Archived workspace = read-only; deleted workspace = inaccessible. Removed/suspended members lose authorization and subscriptions immediately; previous copies on devices must be invalidated/purged where technically possible.
- Task collaboration, volunteer approvals and plan permissions remain separate. Chat messages cannot change task assignment/status or grant collaborator rights.
- Replies/reactions/unread cursors from v3.1 remain in scope; reporting and rate limits required.
- A new member's access to messages predating joining is **OPEN POLICY**; privacy-preserving recommendation: see only messages sent after joining. Leaving member's prior authored content retention follows approved deletion/retention rules.

## Direct messages
- Participants are exactly **two distinct active, verified customer accounts**; no public DMs, group DMs, staff DMs or workspace-owner eavesdropping in MVP. A shared workspace is not itself permission to read anyone's DMs.
- **PROPOSED recipient eligibility:** users may DM only an active person sharing an active workspace, provided neither blocked the other and the recipient permits DM requests. A user can initiate a DM request; recipient accepts before conversation messages can flow. This is a safety default awaiting product sign-off.
- Blocking immediately prevents new messages and notifications in either direction; unblock does not automatically reopen a closed chat. Abuse report does not grant generic staff read access to unrelated messages.
- A user leaving a workspace does **not** automatically delete already-authorized DMs. Future DM eligibility after leaving shared workspace is OPEN POLICY; recommendation: stop new messages unless both participants have expressly accepted continuing the conversation.
- One canonical conversation per unordered pair; avoid duplicates during concurrent creation using a deterministic pair key + unique constraint.
- Participants can delete/hide a DM conversation **for themselves**; this must not delete the other person's copy. Platform-side erasure/retention runs under independent privacy and legal holds.

## Attachments
- Upload using authorized, short-lived pre-signed URLs or proxy streaming; object storage is private, never a public bucket, and the API controls access to each attachment at request time.
- Upload state `PENDING_UPLOAD -> SCANNING -> READY` or `REJECTED`; no downloads/previews until READY. Ownership links attachment to exactly one chat message and one chat context (workspace room or DM).
- Filename is untrusted and must be sanitized for display. Validate magic bytes, MIME, extension and size on backend; malware scan; restrict dangerous formats and active content. Reject EXIF/location leaks where reasonable for previews.
- A workspace attachment needs current membership to download; DM attachment needs DM participant authorization and block/deletion-state checks. Never grant attachment access solely via guessed object keys.
- **PROPOSED:** maximum 10 MB/file, 5 attachments/message, allow JPEG/PNG/WEBP/PDF/TXT initially; enforce quotas and upload/scan timeouts. These are NOT yet approved product settings.

## Non-goals for MVP 1.0
- Voice calls, video calls, screen sharing, recordings, direct-message group chats, E2EE marketing claims, search across all customer messages, public channel discovery, chat bots and broad AI summarization.
- Professional support staff must not gain default visibility into private customer communication; moderated evidence access is narrow, justified, audited and reviewed.
