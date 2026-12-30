BEGIN;

-- AlterTable
ALTER TABLE "DirectConversation" ADD COLUMN     "closedAt" TIMESTAMPTZ(3),
ADD COLUMN     "consentRequestId" UUID;

-- AlterTable
ALTER TABLE "DirectMessageRequest" ADD COLUMN     "contextWorkspaceId" UUID,
ADD COLUMN     "pairKey" VARCHAR(80);

-- CreateIndex
CREATE UNIQUE INDEX "DirectConversation_consentRequestId_key" ON "DirectConversation"("consentRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "DirectMessageRequest_pairKey_key" ON "DirectMessageRequest"("pairKey");

-- AddForeignKey
ALTER TABLE "DirectConversation" ADD CONSTRAINT "DirectConversation_consentRequestId_fkey" FOREIGN KEY ("consentRequestId") REFERENCES "DirectMessageRequest"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DirectMessageRequest" ADD CONSTRAINT "DirectMessageRequest_contextWorkspaceId_fkey" FOREIGN KEY ("contextWorkspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- NULL pair/proof fields quarantine legacy records; do not fabricate consent.
ALTER TABLE "DirectMessageRequest" ADD CONSTRAINT dm_managed_resolution CHECK ("pairKey" IS NULL OR ((status='PENDING')=("resolvedAt" IS NULL)));
CREATE FUNCTION dm_request_guard_v35() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected text;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id,NEW."senderId",NEW."recipientId",NEW."pairKey",NEW."contextWorkspaceId",NEW."createdAt") IS DISTINCT FROM (OLD.id,OLD."senderId",OLD."recipientId",OLD."pairKey",OLD."contextWorkspaceId",OLD."createdAt") THEN RAISE EXCEPTION 'request identity immutable' USING ERRCODE='23514'; END IF;
 IF NEW."pairKey" IS NULL THEN RETURN NEW; END IF;
 expected:=least(NEW."senderId"::text COLLATE "C",NEW."recipientId"::text COLLATE "C")||':'||greatest(NEW."senderId"::text COLLATE "C",NEW."recipientId"::text COLLATE "C");
 IF NEW."senderId"=NEW."recipientId" OR NEW."pairKey"<>expected OR NEW."contextWorkspaceId" IS NULL THEN RAISE EXCEPTION 'invalid request binding' USING ERRCODE='23514'; END IF;
 PERFORM id FROM "User" WHERE id IN (NEW."senderId",NEW."recipientId") ORDER BY id FOR SHARE;
 PERFORM pg_advisory_xact_lock(hashtextextended('dm-pair:'||expected,0));
 IF TG_OP='UPDATE' AND OLD.status<>'PENDING' AND (NEW.status,NEW."resolvedAt") IS DISTINCT FROM (OLD.status,OLD."resolvedAt") THEN RAISE EXCEPTION 'resolved consent immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' AND NEW.status<>'PENDING' THEN RAISE EXCEPTION 'request must begin pending' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' OR (TG_OP='UPDATE' AND OLD.status='PENDING' AND NEW.status='ACCEPTED') THEN
  IF EXISTS(SELECT 1 FROM "UserBlock" WHERE ("blockerId"=NEW."senderId" AND "blockedId"=NEW."recipientId") OR ("blockerId"=NEW."recipientId" AND "blockedId"=NEW."senderId")) OR (SELECT count(*) FROM "User" WHERE id IN(NEW."senderId",NEW."recipientId") AND status='ACTIVE' AND "emailVerifiedAt" IS NOT NULL AND "deletedAt" IS NULL)<>2 THEN RAISE EXCEPTION 'ineligible contact' USING ERRCODE='23514'; END IF;
  PERFORM m.id FROM "WorkspaceMember" m JOIN "Workspace" w ON w.id=m."workspaceId" WHERE w.id=NEW."contextWorkspaceId" AND w.status='ACTIVE' AND w.kind IN ('GROUP','BUSINESS') AND m.status='ACTIVE' AND m."userId" IN(NEW."senderId",NEW."recipientId") FOR SHARE OF m,w;
  IF (SELECT count(*) FROM "WorkspaceMember" m JOIN "Workspace" w ON w.id=m."workspaceId" WHERE w.id=NEW."contextWorkspaceId" AND w.status='ACTIVE' AND w.kind IN ('GROUP','BUSINESS') AND m.status='ACTIVE' AND m."userId" IN(NEW."senderId",NEW."recipientId"))<>2 THEN RAISE EXCEPTION 'active shared context required' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dm_request_guard_v35 BEFORE INSERT OR UPDATE ON "DirectMessageRequest" FOR EACH ROW EXECUTE FUNCTION dm_request_guard_v35();
CREATE FUNCTION dm_consent_guard_v35() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r "DirectMessageRequest";
BEGIN
 IF TG_OP='UPDATE' AND ((NEW."consentRequestId" IS DISTINCT FROM OLD."consentRequestId") OR (OLD."closedAt" IS NOT NULL AND NEW."closedAt" IS DISTINCT FROM OLD."closedAt")) THEN RAISE EXCEPTION 'consent binding/closure immutable' USING ERRCODE='23514'; END IF;
 IF NEW."consentRequestId" IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO r FROM "DirectMessageRequest" WHERE id=NEW."consentRequestId" FOR SHARE;
 IF NOT FOUND OR r.status<>'ACCEPTED' OR r."pairKey" IS DISTINCT FROM NEW."pairKey" THEN RAISE EXCEPTION 'accepted canonical consent required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dm_consent_guard_v35 BEFORE INSERT OR UPDATE ON "DirectConversation" FOR EACH ROW EXECUTE FUNCTION dm_consent_guard_v35();
CREATE FUNCTION dm_block_guard_v35() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p text;
BEGIN
 PERFORM id FROM "User" WHERE id IN(NEW."blockerId",NEW."blockedId") ORDER BY id FOR SHARE;
 p:=least(NEW."blockerId"::text COLLATE "C",NEW."blockedId"::text COLLATE "C")||':'||greatest(NEW."blockerId"::text COLLATE "C",NEW."blockedId"::text COLLATE "C");
 PERFORM pg_advisory_xact_lock(hashtextextended('dm-pair:'||p,0));
 UPDATE "DirectConversation" SET "closedAt"=coalesce("closedAt",clock_timestamp()) WHERE "pairKey"=p AND "consentRequestId" IS NOT NULL;
 UPDATE "DirectMessageRequest" SET status='CANCELLED',"resolvedAt"=clock_timestamp() WHERE "pairKey"=p AND status='PENDING';
 RETURN NEW;
END $$;
CREATE TRIGGER dm_block_guard_v35 AFTER INSERT ON "UserBlock" FOR EACH ROW EXECUTE FUNCTION dm_block_guard_v35();
CREATE FUNCTION dm_message_guard_v35() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d "DirectConversation";
BEGIN
 IF NEW."conversationId" IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO d FROM "DirectConversation" WHERE id=NEW."conversationId";
 IF d."consentRequestId" IS NULL THEN RETURN NEW; END IF;
 PERFORM u.id FROM "User" u JOIN "DirectConversationParticipant" p ON p."userId"=u.id WHERE p."conversationId"=d.id ORDER BY u.id FOR SHARE OF u;
 PERFORM pg_advisory_xact_lock(hashtextextended('dm-pair:'||d."pairKey",0));
 SELECT * INTO d FROM "DirectConversation" WHERE id=d.id FOR SHARE;
 IF d."closedAt" IS NOT NULL OR EXISTS(SELECT 1 FROM "UserBlock" WHERE ("blockerId"::text||':'||"blockedId"::text)=d."pairKey" OR ("blockedId"::text||':'||"blockerId"::text)=d."pairKey") OR (SELECT count(*) FROM "User" u JOIN "DirectConversationParticipant" p ON u.id=p."userId" WHERE p."conversationId"=d.id AND u.status='ACTIVE' AND u."emailVerifiedAt" IS NOT NULL AND u."deletedAt" IS NULL)<>2 THEN RAISE EXCEPTION 'DM unavailable' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN NEW."createdAt":=clock_timestamp(); END IF;
 IF NEW.text IS NOT NULL AND char_length(NEW.text)>4000 THEN RAISE EXCEPTION 'invalid DM text' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND NEW.text IS DISTINCT FROM OLD.text AND (OLD.status<>'ACTIVE' OR OLD.text IS NULL OR NEW.version<>OLD.version+1 OR clock_timestamp()>=OLD."createdAt"+interval '15 minutes') THEN RAISE EXCEPTION 'edit deadline or version conflict' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dm_message_guard_v35 BEFORE INSERT OR UPDATE ON "ChatMessage" FOR EACH ROW EXECUTE FUNCTION dm_message_guard_v35();
CREATE INDEX dm_outbox_conversation_feed ON "OutboxEvent" (("safePayload"->>'conversationId'),"createdAt",id) WHERE kind LIKE 'DM_%';
CREATE FUNCTION dm_block_binding_v35() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."blockerId",NEW."blockedId",NEW."createdAt") IS DISTINCT FROM (OLD.id,OLD."blockerId",OLD."blockedId",OLD."createdAt") THEN RAISE EXCEPTION 'block identity immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dm_block_binding_v35 BEFORE UPDATE ON "UserBlock" FOR EACH ROW EXECUTE FUNCTION dm_block_binding_v35();
COMMIT;
