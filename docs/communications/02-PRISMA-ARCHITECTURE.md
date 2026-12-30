# Prisma / PostgreSQL communications design

## Canonical schema draft
`backend/prisma/schema.prisma` contains original customer and independent staff models plus the new `WorkspaceChatRoom`, `ChatMessage`, `ChatReaction`, `ChatReadCursor`, `ChatMessageReport`, `ChatAttachment`, `DirectConversation`, `DirectConversationParticipant`, and `DirectMessageRequest` models. `ChatMessage` uses mutually exclusive `roomId` / `conversationId` foreign keys, enforced by **raw SQL CHECK**, because Prisma cannot express exclusive-or.

## Critical relational constraints and migrations
- `ChatMessage` must reference exactly one workspace room or private conversation; add `CHECK ((room_id IS NULL) <> (conversation_id IS NULL))` after mapping column names or using Prisma-generated identifiers.
- `ChatAttachment` links one message, with a DB uniqueness constraint on storage key; service must validate message's context, file owner and `READY` scan before download.
- Unique unordered DM pair via a canonical `pairKey` computed from sorted UUIDs, plus unique constraint. Service must verify authenticated user is in participant list.
- Two distinct participants for DMs, enforced by application checks and transactional creation; optionally a DB trigger to enforce exactly two active participants (document tradeoff). A uniqueness constraint by `(conversationId,userId)` is not enough alone.
- `ChatReadCursor` requires user=current active workspace member or authorized DM participant on every mutation; no cross-conversation cursor changes. Same-room reply and reaction user authorization validated in services.
- Index messages by `(roomId,createdAt,id)` and `(conversationId,createdAt,id)` with cursor pagination. Build anti-IDOR tests for IDs supplied across workspace and DM boundaries.
- All customer-user foreign keys `onDelete: Restrict` so account erasure cannot silently cascade-delete other members' content; account deletion must pseudonymize where required and comply with legal hold.
- Original User vs Profile PII separation preserved; message bodies are sensitive user-generated content and must not be duplicated into Profile or security logs.

## Safe migration sequence
1. Pin Prisma version and run `npx prisma format` / `npx prisma validate` (no success assumed here).
2. Generate migration **create-only** against a disposable dev database. Add raw SQL exclusivity checks and inspect SQL before applying.
3. Seed sample customers/workspace/chat using fake PII only; test unique DM pair and concurrent sends.
4. Validate rollback, indexes, isolation, backups and retention flows. Never migrate production before successful rehearsals.

**Not complete:** final storage quotas, retention, key management, edit/deletion windows and Prisma version-specific syntax require verification/sign-off.
