BEGIN;

-- CreateEnum
CREATE TYPE "ChatHistoryPolicy" AS ENUM ('FULL_AVAILABLE', 'FROM_JOIN', 'RECENT_30_DAYS');

-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "epochId" UUID,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "WorkspaceChatRoom" ADD COLUMN     "historyPolicy" "ChatHistoryPolicy" NOT NULL DEFAULT 'FULL_AVAILABLE',
ADD COLUMN     "policyVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "ChatPolicyEpoch" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "policy" "ChatHistoryPolicy" NOT NULL,
    "effectiveAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatPolicyEpoch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMembershipPeriod" (
    "id" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "admittedAt" TIMESTAMPTZ(3) NOT NULL,
    "endedAt" TIMESTAMPTZ(3),
    "provenance" VARCHAR(32) NOT NULL,

    CONSTRAINT "ChatMembershipPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessageRevision" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "previousText" TEXT NOT NULL,
    "newText" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessageRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatRateEvent" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "operation" VARCHAR(16) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatRateEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatSocketLease" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatSocketLease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatSocketReceipt" (
    "leaseId" UUID NOT NULL,
    "eventId" UUID NOT NULL,

    CONSTRAINT "ChatSocketReceipt_pkey" PRIMARY KEY ("leaseId","eventId")
);

-- CreateTable
CREATE TABLE "ChatInvitationDisclosure" (
    "invitationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "policyVersion" INTEGER NOT NULL,
    "reviewedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatInvitationDisclosure_pkey" PRIMARY KEY ("invitationId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChatPolicyEpoch_roomId_version_key" ON "ChatPolicyEpoch"("roomId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ChatPolicyEpoch_id_roomId_key" ON "ChatPolicyEpoch"("id", "roomId");

-- CreateIndex
CREATE INDEX "ChatMembershipPeriod_membershipId_endedAt_idx" ON "ChatMembershipPeriod"("membershipId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessageRevision_messageId_version_key" ON "ChatMessageRevision"("messageId", "version");

-- CreateIndex
CREATE INDEX "ChatRateEvent_userId_operation_createdAt_idx" ON "ChatRateEvent"("userId", "operation", "createdAt");

-- CreateIndex
CREATE INDEX "ChatSocketLease_userId_expiresAt_idx" ON "ChatSocketLease"("userId", "expiresAt");

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_epochId_roomId_fkey" FOREIGN KEY ("epochId", "roomId") REFERENCES "ChatPolicyEpoch"("id", "roomId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatPolicyEpoch" ADD CONSTRAINT "ChatPolicyEpoch_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "WorkspaceChatRoom"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMembershipPeriod" ADD CONSTRAINT "ChatMembershipPeriod_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "WorkspaceMember"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessageRevision" ADD CONSTRAINT "ChatMessageRevision_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatRateEvent" ADD CONSTRAINT "ChatRateEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatSocketLease" ADD CONSTRAINT "ChatSocketLease_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatSocketReceipt" ADD CONSTRAINT "ChatSocketReceipt_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "ChatSocketLease"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatSocketReceipt" ADD CONSTRAINT "ChatSocketReceipt_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "OutboxEvent"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatInvitationDisclosure" ADD CONSTRAINT "ChatInvitationDisclosure_invitationId_fkey" FOREIGN KEY ("invitationId") REFERENCES "WorkspaceInvitation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatInvitationDisclosure" ADD CONSTRAINT "ChatInvitationDisclosure_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- CU-BE-010: additive guards; no historical content is assigned an invented epoch.
UPDATE "WorkspaceChatRoom" r SET "historyPolicy" = CASE WHEN w.kind='BUSINESS' THEN 'FROM_JOIN'::"ChatHistoryPolicy" ELSE 'FULL_AVAILABLE'::"ChatHistoryPolicy" END FROM "Workspace" w WHERE w.id=r."workspaceId";
INSERT INTO "ChatPolicyEpoch" (id,"roomId",version,policy,"effectiveAt") SELECT gen_random_uuid(),id,1,"historyPolicy",clock_timestamp() FROM "WorkspaceChatRoom";
-- joinedAt is existing evidence, not a reconstruction of unrecorded earlier admissions.
INSERT INTO "ChatMembershipPeriod" (id,"membershipId","admittedAt","endedAt",provenance) SELECT gen_random_uuid(),id,"joinedAt",CASE WHEN status='ACTIVE' THEN NULL ELSE "removedAt" END,'LEGACY_CURRENT' FROM "WorkspaceMember";
CREATE UNIQUE INDEX chat_current_period_unique ON "ChatMembershipPeriod" ("membershipId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX chat_live_report_unique ON "ChatMessageReport" ("messageId","reporterId") WHERE status='OPEN';
ALTER TABLE "ChatMembershipPeriod" ADD CONSTRAINT chat_period_order CHECK ("endedAt" IS NULL OR "endedAt">="admittedAt");
ALTER TABLE "ChatMessage" ADD CONSTRAINT chat_positive_version CHECK (version>0);
CREATE FUNCTION chat_membership_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.status='ACTIVE' AND NEW.status='ACTIVE' AND NEW."joinedAt" IS DISTINCT FROM OLD."joinedAt" THEN
  RAISE EXCEPTION 'active admission is immutable' USING ERRCODE='23514';
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='ACTIVE' AND NEW.status<>'ACTIVE' THEN
  UPDATE "ChatMembershipPeriod" SET "endedAt"=clock_timestamp() WHERE "membershipId"=NEW.id AND "endedAt" IS NULL;
 END IF;
 IF NEW.status='ACTIVE' AND (TG_OP='INSERT' OR OLD.status<>'ACTIVE') THEN
  INSERT INTO "ChatMembershipPeriod" (id,"membershipId","admittedAt",provenance) VALUES(gen_random_uuid(),NEW.id,clock_timestamp(),'ADMISSION');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_membership_history AFTER INSERT OR UPDATE ON "WorkspaceMember" FOR EACH ROW EXECUTE FUNCTION chat_membership_period();
CREATE FUNCTION chat_room_defaults() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM "Workspace" WHERE id=NEW."workspaceId" AND kind IN ('GROUP','BUSINESS')) THEN RAISE EXCEPTION 'shared workspace required' USING ERRCODE='23514'; END IF;
 SELECT CASE WHEN kind='BUSINESS' THEN 'FROM_JOIN'::"ChatHistoryPolicy" ELSE 'FULL_AVAILABLE'::"ChatHistoryPolicy" END INTO NEW."historyPolicy" FROM "Workspace" WHERE id=NEW."workspaceId";
 RETURN NEW;
END $$;
CREATE TRIGGER chat_room_default BEFORE INSERT ON "WorkspaceChatRoom" FOR EACH ROW EXECUTE FUNCTION chat_room_defaults();
CREATE FUNCTION chat_initial_epoch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "ChatPolicyEpoch" (id,"roomId",version,policy,"effectiveAt") VALUES(gen_random_uuid(),NEW.id,1,NEW."historyPolicy",clock_timestamp());
 RETURN NEW;
END $$;
CREATE TRIGGER chat_room_epoch AFTER INSERT ON "WorkspaceChatRoom" FOR EACH ROW EXECUTE FUNCTION chat_initial_epoch();
CREATE FUNCTION chat_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'immutable chat evidence' USING ERRCODE='23514'; END $$;
CREATE TRIGGER chat_epoch_immutable BEFORE UPDATE OR DELETE ON "ChatPolicyEpoch" FOR EACH ROW EXECUTE FUNCTION chat_immutable();
CREATE TRIGGER chat_revision_immutable BEFORE UPDATE OR DELETE ON "ChatMessageRevision" FOR EACH ROW EXECUTE FUNCTION chat_immutable();
CREATE FUNCTION chat_message_epoch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE current_epoch "ChatPolicyEpoch";
BEGIN
 IF TG_OP='UPDATE' AND (NEW."createdAt",NEW."epochId") IS DISTINCT FROM (OLD."createdAt",OLD."epochId") THEN RAISE EXCEPTION 'message time and epoch immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' AND NEW."roomId" IS NOT NULL THEN
  SELECT * INTO current_epoch FROM "ChatPolicyEpoch" WHERE "roomId"=NEW."roomId" ORDER BY version DESC LIMIT 1;
  NEW."epochId":=current_epoch.id;
  NEW."createdAt":=clock_timestamp();
 END IF;
 IF NEW."roomId" IS NOT NULL AND NEW.text IS NOT NULL AND (char_length(NEW.text)>4000) THEN RAISE EXCEPTION 'invalid chat text' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_message_epoch BEFORE INSERT OR UPDATE ON "ChatMessage" FOR EACH ROW EXECUTE FUNCTION chat_message_epoch_guard();
CREATE FUNCTION chat_room_change_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."workspaceId",NEW."createdAt") IS DISTINCT FROM (OLD.id,OLD."workspaceId",OLD."createdAt") THEN RAISE EXCEPTION 'room context immutable' USING ERRCODE='23514'; END IF;
 IF NEW."historyPolicy" IS DISTINCT FROM OLD."historyPolicy" AND NEW."policyVersion"<>OLD."policyVersion"+1 THEN RAISE EXCEPTION 'policy version required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_room_change BEFORE UPDATE ON "WorkspaceChatRoom" FOR EACH ROW EXECUTE FUNCTION chat_room_change_guard();
CREATE FUNCTION chat_policy_consistency() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r "WorkspaceChatRoom"; e "ChatPolicyEpoch";
BEGIN
 SELECT * INTO r FROM "WorkspaceChatRoom" WHERE id=NEW.id;
 SELECT * INTO e FROM "ChatPolicyEpoch" WHERE "roomId"=r.id ORDER BY version DESC LIMIT 1;
 IF NOT FOUND OR (e.policy,e.version) IS DISTINCT FROM (r."historyPolicy",r."policyVersion") THEN RAISE EXCEPTION 'policy epoch required' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER chat_policy_consistent AFTER INSERT OR UPDATE ON "WorkspaceChatRoom" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION chat_policy_consistency();
CREATE FUNCTION chat_period_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR (NEW.id,NEW."membershipId",NEW."admittedAt",NEW.provenance) IS DISTINCT FROM (OLD.id,OLD."membershipId",OLD."admittedAt",OLD.provenance) OR OLD."endedAt" IS NOT NULL THEN RAISE EXCEPTION 'admission evidence immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_period_evidence BEFORE UPDATE OR DELETE ON "ChatMembershipPeriod" FOR EACH ROW EXECUTE FUNCTION chat_period_immutable();
-- Enforce clock/version boundaries at the write itself, after any lock wait.
CREATE FUNCTION chat_edit_deadline() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."roomId" IS NOT NULL AND NEW.text IS DISTINCT FROM OLD.text THEN
  IF OLD.status<>'ACTIVE' OR OLD.text IS NULL OR clock_timestamp()>=OLD."createdAt"+interval '15 minutes' OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'edit deadline or version conflict' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_edit_window BEFORE UPDATE ON "ChatMessage" FOR EACH ROW EXECUTE FUNCTION chat_edit_deadline();
CREATE INDEX chat_outbox_workspace_feed ON "OutboxEvent" (("safePayload"->>'workspaceId'),"createdAt",id) WHERE kind LIKE 'CHAT_%';
CREATE FUNCTION chat_epoch_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r "WorkspaceChatRoom";
BEGIN
 SELECT * INTO r FROM "WorkspaceChatRoom" WHERE id=NEW."roomId" FOR UPDATE;
 IF NOT FOUND OR NEW.version<>r."policyVersion" OR NEW.policy<>r."historyPolicy" OR (NEW.version>1 AND NOT EXISTS(SELECT 1 FROM "ChatPolicyEpoch" WHERE "roomId"=NEW."roomId" AND version=NEW.version-1)) THEN RAISE EXCEPTION 'invalid policy transition' USING ERRCODE='23514'; END IF;
 NEW."effectiveAt":=clock_timestamp();
 RETURN NEW;
END $$;
CREATE TRIGGER chat_epoch_insert BEFORE INSERT ON "ChatPolicyEpoch" FOR EACH ROW EXECUTE FUNCTION chat_epoch_insert_guard();

ALTER TABLE "ChatMessage" ADD CONSTRAINT chat_dm_no_workspace_epoch CHECK ("conversationId" IS NULL OR "epochId" IS NULL);

COMMIT;
