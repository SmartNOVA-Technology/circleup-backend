> Workspace chat update: the approved [v3.4 policy](../governance/CU-BE-010-CHAT-POLICY-v3.4.md) governs history, rejoining, edits/deletes, moderation, disclosure and limits. See [CU-BE-010 implementation](../chat/cu-be-010.md). Older conflicting proposals below are historical; separate DM/file/release gates remain.

> **SUPERSEDED FOR COMMUNICATION SCOPE BY v3.2.** Read `communications/01-BUSINESS-RULES.md` first. Any statement here excluding direct messages or chat attachments no longer applies; other previously approved workspace-chat rules remain in force unless explicitly superseded.

# CircleUp chat — BR-CHAT-001, MVP addition

Status: **Feature requested and approved for MVP**. Detailed defaults below are implementation recommendations requiring review where indicated.

## Purpose and scope
- One chat room per active GROUP or BUSINESS workspace. No global/public discovery room, cross-workspace messaging, direct messages, voice/video calls or message-to-task automation in MVP.
- Personal workspace has no group room. Users use the same customer account and workspace membership; chat is NOT internal staff support chat.
- Only verified ACTIVE users with active membership can read, send, react, or receive unread events. Removing/leaving workspace immediately revokes access, subscriptions, file access and future notifications.
- Archive workspace => chat read-only. Soft delete workspace => messages hidden/inaccessible through customer endpoints; restore according to workspace policy. Existing data follows approved retention/erasure process (not yet final).
- A single room is provisioned idempotently with workspace creation or lazily on first access. Workspace OWNER/ADMIN do not gain access outside their workspace. Internal management cannot casually read private conversations.

## MVP message behavior (proposed defaults)
- UTF-8 text, emojis, single-level reply-to, lightweight emoji reactions, read/unread cursor, pagination and notifications. Text limit suggested 2,000 Unicode characters per message; configurable after usability testing.
- Sender can edit/delete their own message within an initially **proposed** 15-minute edit window; moderators (OWNER/ADMIN) can hide reported messages for safety, always with a recorded reason. Prefer soft-delete/tombstone; do not render removed body.
- Reply target must belong to same workspace and must be visible to the requesting member. Messages ordered using server timestamps + monotonic IDs; pagination by opaque cursor rather than page offset.
- Do not grant task status, assignee or plan-edit permissions through chat. Chat cannot convert text into tasks during MVP.
- Guest/read-only public invite preview must never expose room contents. New members should by default see chat from joining onward **proposed privacy default**; final history visibility requires explicit sign-off.
- Chat attachments, read receipts per person, typing indicators, presence, GIF integration, DMs, audio/video, and public searchable chat are **out of scope** until approved. Supporting task attachments remain governed by their existing policies.

## Safety/privacy
- Do not persist message content in analytics, URLs, push notification previews by default, exception logs or external telemetry. Notification wording: 'New message in December Vacation' rather than revealing private body on lock screen.
- Report message with reason and rate limits. Reporting routes expose only minimum metadata and explicit case access; no blanket admin content viewing.
- Abuse controls: per-user and per-workspace throttling, flood detection, max message length, block malformed HTML, sanitize rendered content, no active HTML, audit moderation actions.
- Document service-side encryption in transit and at rest, access control and backup retention. Do not advertise end-to-end encryption absent a separately designed protocol.
- Workspace chat retention duration, message deletion window, moderator powers and whether new members see chat history are **OPEN for final approval**; do not invent legal defaults.
