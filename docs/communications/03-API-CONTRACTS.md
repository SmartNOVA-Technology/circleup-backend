> Workspace chat update: the approved [v3.4 policy](../governance/CU-BE-010-CHAT-POLICY-v3.4.md) governs history, rejoining, edits/deletes, moderation, disclosure and limits. See [CU-BE-010 implementation](../chat/cu-be-010.md). Older conflicting proposals below are historical; separate DM/file/release gates remain.

# Communications API and realtime contracts — draft

All customer endpoints are under `/api/v1` and require verified ACTIVE customer session; internal staff authentication never accepted as a customer token. The exact error envelope follows the existing v2.4/v3.0 API contract.

## Workspace room
- `GET /workspaces/{workspaceId}/chat/messages?cursor&limit` — active member only.
- `POST /workspaces/{workspaceId}/chat/messages` — body `{text?, replyToMessageId?, attachmentIds?, clientMessageId}`. Text OR >=1 READY attachment required. Idempotent on sender+clientMessageId.
- `PATCH /workspaces/{workspaceId}/chat/messages/{messageId}` — author and current policy window; text only; audited.
- `DELETE /workspaces/{workspaceId}/chat/messages/{messageId}` — authorized tombstone; do not destroy evidence needed by justified safety report.
- `POST /workspaces/{workspaceId}/chat/messages/{messageId}/reports` — active member; limited evidence for authorized moderator.
- Reply/reaction/unread routes stay as v3.1 (must implement DTOs consistently).

## Direct messages and permission controls
- `POST /dm/requests` `{recipientUserId}` — creates pending consent request if policy permits; no user enumeration in errors.
- `POST /dm/requests/{requestId}/accept` / `.../decline` — recipient only; accept atomically creates/gets unique conversation.
- `GET /dm/conversations` — participant only, cursor paginated.
- `GET /dm/conversations/{conversationId}/messages?cursor&limit` — one of two participants.
- `POST /dm/conversations/{conversationId}/messages` `{text?,replyToMessageId?,attachmentIds?,clientMessageId}` — active participant with no block/closed state; idempotent.
- `PATCH /dm/conversations/{conversationId}/messages/{messageId}` and `DELETE` — author with defined edit/deletion policy.
- `POST /dm/conversations/{conversationId}/read` — authenticated participant updates own cursor.
- `POST /users/{userId}/block` and `DELETE /users/{userId}/block` — self-executed blocks only; this blocks DM delivery.
- `POST /dm/conversations/{conversationId}/reports` — abuse report, minimum necessary evidence only.
- No endpoint for workspace OWNER/ADMIN to retrieve participants' DMs.

## Attachment handshake
- `POST /chat/attachments/upload-intents` `{contextType: WORKSPACE|DM, workspaceId?, conversationId?, fileName, mimeType, byteSize, checksum?}` -> opaque intent ID, short-lived upload URL/headers; only after authorization and quota checks. A short-lived upload URL does not confer future download access.
- `POST /chat/attachments/{attachmentId}/complete` — confirms server-side object metadata, transitions to `SCANNING`. Do not trust client-supplied scan status.
- `GET /chat/attachments/{attachmentId}/download` — checks context, current customer membership/DM participant, retention state and scan READY, then issues short-lived read URL.
- `DELETE /chat/attachments/{attachmentId}` — authorized message owner/moderator subject to report/legal hold policy; tombstone + async storage cleanup.

## Realtime (authenticated Socket.IO proposal)
Events: `chat.message.created|updated|deleted`, `chat.attachment.ready|rejected`, `chat.read.updated`, `dm.request.created|accepted|declined`, `dm.message.created|updated|deleted`, `dm.block.changed`. Subscribe to workspace and DM rooms only after validating user context; recheck on reconnect and remove access on membership removal, block and account suspension. Never emit attachment object keys, private email, full message body in logs or notifications. WebSocket events are at-least-once; REST cursors recover gaps. Publish only after DB commit/outbox.

## DTO and HTTP behavior
- API returns server-generated IDs, timestamps, author-safe display snapshot via privacy-aware Profile serializer; never expose `User.emailNormalized`, passwordHash, management identity or object storage keys.
- Use 400 invalid payload, 401 no auth, 403 forbidden, 404 scoped not-found, 409 duplicate/conflict, 413 oversize, 415 unsupported type, 429 throttled. Do not reveal whether a private conversation with someone exists to unauthorized users.
- All user input validated; refuse arbitrary JSON patches for senderId, participant IDs, scan result, role, timestamps and audit fields.
- This is a route inventory and contract draft; the full generated OpenAPI schemas still must be completed and frozen before multi-repo frontend integration.
