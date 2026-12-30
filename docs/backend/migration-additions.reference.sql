-- MANUAL migration additions to reviewed Prisma-generated migration SQL.
-- PostgreSQL column names correspond to camelCase Prisma fields without @map.
ALTER TABLE "ChatMessage"
  ADD CONSTRAINT "chat_message_exactly_one_context"
  CHECK (("roomId" IS NULL) <> ("conversationId" IS NULL));
ALTER TABLE "ChatReadCursor"
  ADD CONSTRAINT "chat_cursor_exactly_one_context"
  CHECK (("roomId" IS NULL) <> ("conversationId" IS NULL));
CREATE UNIQUE INDEX "chat_cursor_workspace_unique" ON "ChatReadCursor"("userId", "roomId") WHERE "roomId" IS NOT NULL;
CREATE UNIQUE INDEX "chat_cursor_dm_unique" ON "ChatReadCursor"("userId", "conversationId") WHERE "conversationId" IS NOT NULL;
-- Restrict message reply context and exact DM participant count via services/transactional tests;
-- if DB triggers are introduced, review and test carefully to preserve migration safety.
