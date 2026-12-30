> **v3.2 supersession:** This is a prior proposal, not the canonical complete communications data model. See `communications/02-PRISMA-ARCHITECTURE.md` and `backend/prisma/schema.prisma`.

# Chat data model, APIs and real-time contract

## Prisma model proposal (integrate into canonical schema; not yet prisma-validated)

```prisma
enum ChatMessageStatus { ACTIVE DELETED MODERATED }
model WorkspaceChatRoom {
  id String @id @default(uuid())
  workspaceId String @unique
  createdAt DateTime @default(now())
  messages ChatMessage[]
}
model ChatMessage {
  id String @id @default(uuid())
  roomId String
  senderId String
  body String @db.Text
  replyToMessageId String?
  status ChatMessageStatus @default(ACTIVE)
  createdAt DateTime @default(now())
  editedAt DateTime?
  deletedAt DateTime?
  deletedById String?
  room WorkspaceChatRoom @relation(fields: [roomId], references: [id])
  reactions ChatReaction[]
  @@index([roomId, createdAt, id])
}
model ChatReaction {
  id String @id @default(uuid())
  messageId String
  userId String
  emoji String
  createdAt DateTime @default(now())
  message ChatMessage @relation(fields: [messageId], references: [id])
  @@unique([messageId, userId, emoji])
}
model ChatReadCursor {
  id String @id @default(uuid())
  roomId String
  userId String
  lastReadMessageId String?
  lastReadAt DateTime?
  @@unique([roomId, userId])
}
model ChatMessageReport {
  id String @id @default(uuid())
  messageId String
  reporterId String
  reason String
  status String @default("OPEN")
  createdAt DateTime @default(now())
  @@index([messageId])
}
```

**Important:** This is a relationship sketch, not a validated drop-in Prisma schema. Add missing explicit relations to Workspace/User models, foreign keys, same-room reply validation, appropriate referential actions, workspace scoping, audit metadata and privacy controls before `prisma validate`.

## REST under `/api/v1/workspaces/:workspaceId/chat`
- `GET /messages?cursor=&limit=` — active workspace member; opaque pagination.
- `POST /messages` — sender active member; text and optional reply-to ID; idempotency key suggested; send rate limits.
- `PATCH /messages/:messageId` — author only; editable window is OPEN decision.
- `DELETE /messages/:messageId` — author or authorized workspace moderator by explicit policy; tombstone, audit.
- `PUT /messages/:messageId/reactions/:emoji` / `DELETE` — current member only.
- `POST /read` — update own last-read cursor only.
- `POST /messages/:messageId/reports` — report to moderation without granting reporting user elevated access.

## Real time
- Authenticated WebSocket gateway (Socket.IO or native WS subject to package choice) using same staff/customer session boundaries and workspace membership checks as REST.
- Room subscription `workspace:{id}:chat` only after authorization. Validate membership on reconnect, every join and sensitive actions; revoke connections when membership removed or account suspended. Never trust client room IDs or roles.
- Server publishes `chat.message.created`, `.edited`, `.deleted`, `chat.reaction.changed`, `chat.unread.changed` after successful transaction/outbox dispatch.
- Delivery is at-least-once/reconnectable: deduplicate by message ID; fetch gaps via REST cursors. Ordering is server-authoritative; no assumption of exactly-once WebSocket delivery.
- Scale-out requires shared adapter/broker; avoid dependency on a single Node process for correctness. Use authenticated HTTP polling as fallback for MVP if needed.
- Web and Expo clients consume same REST response schema and event payloads. No direct DB and no cross-repository imports.

## Required tests
1. Nonmember cannot list/send/subscribe; removed member disconnects immediately.
2. Personal workspace has no group chat; archived group is read-only.
3. Same-room replies only; no leaked message bodies in errors, logs or notifications.
4. Sender edit/delete restrictions, moderator audit trails, safe Unicode/HTML rendering.
5. Concurrent sends/reconnects, missing/out-of-order events, cursor pagination and reaction idempotency.
6. Prevent replay/subscription after suspension, cross-workspace IDOR, chat flooding and excessive payloads.
