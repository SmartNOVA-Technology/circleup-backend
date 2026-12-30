BEGIN;
-- CreateEnum
CREATE TYPE "FileState" AS ENUM ('PENDING_UPLOAD', 'SCANNING', 'READY', 'REJECTED', 'DELETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "FileContext" AS ENUM ('WORKSPACE_CHAT', 'DIRECT_MESSAGE', 'TASK');

-- CreateEnum
CREATE TYPE "FileScanState" AS ENUM ('QUEUED', 'LEASED', 'RETRY', 'COMPLETE', 'DEAD');

-- AlterTable
ALTER TABLE "TaskAttachment" ADD COLUMN     "fileId" UUID;

-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "initialFileIds" UUID[] DEFAULT ARRAY[]::UUID[];

-- AlterTable
ALTER TABLE "ChatAttachment" ADD COLUMN     "fileId" UUID;

-- CreateTable
CREATE TABLE "FileQuota" (
    "userId" UUID NOT NULL,
    "usedBytes" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "FileQuota_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "StoredFile" (
    "id" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "context" "FileContext" NOT NULL,
    "workspaceId" UUID,
    "roomId" UUID,
    "conversationId" UUID,
    "taskId" UUID,
    "planId" UUID,
    "clientUploadId" VARCHAR(128) NOT NULL,
    "originalName" VARCHAR(255) NOT NULL,
    "claimedMime" VARCHAR(120) NOT NULL,
    "extension" VARCHAR(8) NOT NULL,
    "reservedBytes" BIGINT NOT NULL,
    "chargedBytes" BIGINT NOT NULL,
    "expectedSha256" CHAR(64) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "objectVersion" TEXT,
    "observedBytes" BIGINT,
    "verifiedSha256" CHAR(64),
    "verifiedMime" VARCHAR(120),
    "state" "FileState" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "previousState" "FileState",
    "failureCode" VARCHAR(32),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3),
    "uploadStartedAt" TIMESTAMPTZ(3),
    "uploadedAt" TIMESTAMPTZ(3),
    "scannedAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "reservationReleasedAt" TIMESTAMPTZ(3),

    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FileScanJob" (
    "id" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "state" "FileScanState" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseToken" UUID,
    "leaseUntil" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "failureCode" VARCHAR(32),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileScanJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoredFile_storageKey_key" ON "StoredFile"("storageKey");

-- CreateIndex
CREATE INDEX "StoredFile_state_expiresAt_idx" ON "StoredFile"("state", "expiresAt");

-- CreateIndex
CREATE INDEX "StoredFile_ownerUserId_state_createdAt_idx" ON "StoredFile"("ownerUserId", "state", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StoredFile_ownerUserId_clientUploadId_key" ON "StoredFile"("ownerUserId", "clientUploadId");

-- CreateIndex
CREATE UNIQUE INDEX "FileScanJob_fileId_key" ON "FileScanJob"("fileId");

-- CreateIndex
CREATE INDEX "FileScanJob_state_availableAt_leaseUntil_idx" ON "FileScanJob"("state", "availableAt", "leaseUntil");

-- CreateIndex
CREATE UNIQUE INDEX "TaskAttachment_fileId_key" ON "TaskAttachment"("fileId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatAttachment_fileId_key" ON "ChatAttachment"("fileId");

-- AddForeignKey
ALTER TABLE "TaskAttachment" ADD CONSTRAINT "TaskAttachment_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FileQuota" ADD CONSTRAINT "FileQuota_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_workspaceId_ownerUserId_fkey" FOREIGN KEY ("workspaceId", "ownerUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_roomId_workspaceId_fkey" FOREIGN KEY ("roomId", "workspaceId") REFERENCES "WorkspaceChatRoom"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "DirectConversation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_taskId_workspaceId_fkey" FOREIGN KEY ("taskId", "workspaceId") REFERENCES "Task"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FileScanJob" ADD CONSTRAINT "FileScanJob_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Reviewed SQL-only controls. Existing migration files/guards remain unchanged.
ALTER TABLE "FileQuota" ADD CONSTRAINT file_quota_capacity CHECK ("usedBytes" BETWEEN 0 AND 500000000);
ALTER TABLE "StoredFile"
 ADD CONSTRAINT file_size_bounds CHECK ("reservedBytes" BETWEEN 1 AND 25000000 AND "chargedBytes" BETWEEN 0 AND "reservedBytes" AND ("observedBytes" IS NULL OR "observedBytes" BETWEEN 1 AND "reservedBytes")),
 ADD CONSTRAINT file_digest_shape CHECK ("expectedSha256" ~ '^[0-9a-f]{64}$' AND ("verifiedSha256" IS NULL OR "verifiedSha256"="expectedSha256")),
 ADD CONSTRAINT file_context_shape CHECK (
  (context='WORKSPACE_CHAT' AND "roomId" IS NOT NULL AND "workspaceId" IS NOT NULL AND "conversationId" IS NULL AND "taskId" IS NULL AND "planId" IS NULL) OR
  (context='DIRECT_MESSAGE' AND "conversationId" IS NOT NULL AND "roomId" IS NULL AND "workspaceId" IS NULL AND "taskId" IS NULL AND "planId" IS NULL) OR
  (context='TASK' AND "taskId" IS NOT NULL AND "planId" IS NOT NULL AND "workspaceId" IS NOT NULL AND "roomId" IS NULL AND "conversationId" IS NULL)),
 ADD CONSTRAINT file_verified_type CHECK ("verifiedMime" IS NULL OR "verifiedMime"="claimedMime"),
 ADD CONSTRAINT file_clean_proof CHECK (state<>'READY' OR ("verifiedSha256"="expectedSha256" AND "verifiedSha256" IS NOT NULL AND "verifiedMime" IS NOT NULL AND "scannedAt" IS NOT NULL AND "uploadedAt" IS NOT NULL AND "objectVersion" IS NOT NULL AND "observedBytes" IS NOT NULL)),
 ADD CONSTRAINT file_deleted_state CHECK ((state='DELETED')=("deletedAt" IS NOT NULL)),
 ADD CONSTRAINT file_release_proof CHECK ("reservationReleasedAt" IS NULL OR (state='EXPIRED' AND "uploadStartedAt" IS NULL AND "objectVersion" IS NULL AND "chargedBytes"=0)),
 ADD CONSTRAINT file_type_allowlist CHECK ((extension IN ('jpg','jpeg') AND "claimedMime"='image/jpeg') OR (extension='png' AND "claimedMime"='image/png') OR (extension='webp' AND "claimedMime"='image/webp') OR (extension='pdf' AND "claimedMime"='application/pdf') OR (extension='docx' AND "claimedMime"='application/vnd.openxmlformats-officedocument.wordprocessingml.document') OR (extension='xlsx' AND "claimedMime"='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') OR (extension='txt' AND "claimedMime"='text/plain'));
ALTER TABLE "FileScanJob" ADD CONSTRAINT file_job_lease CHECK ((state='LEASED')=("leaseToken" IS NOT NULL AND "leaseUntil" IS NOT NULL)), ADD CONSTRAINT file_job_attempts CHECK (attempts>=0);
ALTER TABLE "ChatMessage" ADD CONSTRAINT file_initial_count CHECK (cardinality("initialFileIds")<=5 AND array_position("initialFileIds",NULL) IS NULL);
CREATE FUNCTION file_guard_v36() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'physical file purge is not approved' USING ERRCODE='23514'; END IF;
 IF NEW.context='TASK' AND NOT EXISTS(SELECT 1 FROM "Task" WHERE id=NEW."taskId" AND "planId"=NEW."planId" AND "workspaceId"=NEW."workspaceId") THEN RAISE EXCEPTION 'file task scope mismatch' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.state<>'PENDING_UPLOAD' OR NEW."chargedBytes"<>NEW."reservedBytes" OR NEW."reservationReleasedAt" IS NOT NULL OR NEW."uploadStartedAt" IS NOT NULL OR NEW."objectVersion" IS NOT NULL THEN RAISE EXCEPTION 'invalid initial file state' USING ERRCODE='23514'; END IF;
 ELSE
  IF (NEW.id,NEW."ownerUserId",NEW.context,NEW."workspaceId",NEW."roomId",NEW."conversationId",NEW."taskId",NEW."planId",NEW."clientUploadId",NEW."originalName",NEW."claimedMime",NEW.extension,NEW."reservedBytes",NEW."expectedSha256",NEW."storageKey",NEW."createdAt",NEW."expiresAt") IS DISTINCT FROM (OLD.id,OLD."ownerUserId",OLD.context,OLD."workspaceId",OLD."roomId",OLD."conversationId",OLD."taskId",OLD."planId",OLD."clientUploadId",OLD."originalName",OLD."claimedMime",OLD.extension,OLD."reservedBytes",OLD."expectedSha256",OLD."storageKey",OLD."createdAt",OLD."expiresAt") THEN RAISE EXCEPTION 'file identity immutable' USING ERRCODE='23514'; END IF;
  IF OLD."uploadStartedAt" IS NOT NULL AND NEW."uploadStartedAt" IS DISTINCT FROM OLD."uploadStartedAt" OR OLD."objectVersion" IS NOT NULL AND (NEW."objectVersion",NEW."observedBytes",NEW."uploadedAt") IS DISTINCT FROM (OLD."objectVersion",OLD."observedBytes",OLD."uploadedAt") THEN RAISE EXCEPTION 'object identity immutable' USING ERRCODE='23514'; END IF;
  IF OLD."reservationReleasedAt" IS NOT NULL AND NEW."reservationReleasedAt" IS DISTINCT FROM OLD."reservationReleasedAt" THEN RAISE EXCEPTION 'reservation already released' USING ERRCODE='23514'; END IF;
  IF NEW.state='DELETED' AND OLD.state<>'DELETED' AND NEW."previousState" IS DISTINCT FROM OLD.state THEN RAISE EXCEPTION 'invalid soft deletion receipt' USING ERRCODE='23514'; END IF;
  IF NEW.state IS DISTINCT FROM OLD.state AND NOT (
    (OLD.state='PENDING_UPLOAD' AND NEW.state IN ('SCANNING','REJECTED','DELETED','EXPIRED')) OR
    (OLD.state='SCANNING' AND NEW.state IN ('READY','REJECTED','DELETED')) OR
    (OLD.state IN ('READY','REJECTED') AND NEW.state='DELETED') OR
    (OLD.state='DELETED' AND OLD."previousState"='READY' AND NEW.state='READY')) THEN RAISE EXCEPTION 'invalid file transition' USING ERRCODE='23514'; END IF;
  IF NEW."chargedBytes"<>OLD."chargedBytes" AND NOT (
    (OLD.state='PENDING_UPLOAD' AND NEW.state='SCANNING' AND NEW."chargedBytes"=NEW."observedBytes") OR
    (OLD.state='PENDING_UPLOAD' AND NEW.state='EXPIRED' AND NEW."uploadStartedAt" IS NULL AND NEW."expiresAt"<=clock_timestamp() AND NEW."reservationReleasedAt" IS NOT NULL AND NEW."chargedBytes"=0)) THEN RAISE EXCEPTION 'unapproved quota release' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER file_guard_v36 BEFORE INSERT OR UPDATE OR DELETE ON "StoredFile" FOR EACH ROW EXECUTE FUNCTION file_guard_v36();
CREATE FUNCTION file_quota_v36() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE delta bigint;
BEGIN
 delta:=NEW."chargedBytes";
 IF TG_OP='UPDATE' THEN delta:=delta-OLD."chargedBytes"; END IF;
 INSERT INTO "FileQuota" ("userId","usedBytes") VALUES(NEW."ownerUserId",0) ON CONFLICT DO NOTHING;
 UPDATE "FileQuota" SET "usedBytes"="usedBytes"+delta WHERE "userId"=NEW."ownerUserId";
 RETURN NULL;
END $$;
CREATE TRIGGER file_quota_v36 AFTER INSERT OR UPDATE OF "chargedBytes" ON "StoredFile" FOR EACH ROW EXECUTE FUNCTION file_quota_v36();
CREATE FUNCTION file_quota_manual_guard_v36() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF pg_trigger_depth()<2 AND (TG_OP<>'INSERT' OR NEW."usedBytes"<>0) THEN RAISE EXCEPTION 'quota is maintained by file ledger' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER file_quota_manual_guard_v36 BEFORE INSERT OR UPDATE OR DELETE ON "FileQuota" FOR EACH ROW EXECUTE FUNCTION file_quota_manual_guard_v36();
CREATE FUNCTION file_attachment_v36() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f "StoredFile"; m "ChatMessage"; n integer;
BEGIN
 IF TG_OP='UPDATE' AND NEW."fileId" IS DISTINCT FROM OLD."fileId" THEN RAISE EXCEPTION 'file reference immutable' USING ERRCODE='23514'; END IF;
 IF TG_TABLE_NAME='ChatAttachment' THEN
  PERFORM 1 FROM "ChatMessage" WHERE id=NEW."messageId" FOR UPDATE;
  SELECT count(*) INTO n FROM "ChatAttachment" WHERE "messageId"=NEW."messageId" AND status<>'DELETED' AND id<>NEW.id;
  IF NEW.status<>'DELETED' AND n>=5 THEN RAISE EXCEPTION 'message attachment limit' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW."fileId" IS NULL THEN RETURN NEW; END IF; -- Legacy metadata remains retained, never exposed as verified by new APIs.
 SELECT * INTO f FROM "StoredFile" WHERE id=NEW."fileId" FOR UPDATE;
 IF TG_TABLE_NAME='ChatAttachment' THEN
  SELECT * INTO m FROM "ChatMessage" WHERE id=NEW."messageId" FOR UPDATE;
  IF NOT FOUND OR f.context='TASK' OR (f."roomId",f."workspaceId",f."conversationId",f."ownerUserId",f."storageKey",f."originalName",f."claimedMime",f."observedBytes") IS DISTINCT FROM (NEW."roomId",NEW."workspaceId",NEW."conversationId",NEW."uploadedById",NEW."storageKey",NEW."originalName",NEW."claimedMime",NEW."byteSize") OR m."senderId"<>f."ownerUserId" THEN RAISE EXCEPTION 'file message scope mismatch' USING ERRCODE='23514'; END IF;
  IF NEW.status='READY' AND (f.state<>'READY' OR NEW."scannedAt" IS DISTINCT FROM f."scannedAt" OR NEW."verifiedMime" IS DISTINCT FROM f."verifiedMime") THEN RAISE EXCEPTION 'file not clean' USING ERRCODE='23514'; END IF;
  IF TG_OP='INSERT' AND m.status<>'ACTIVE' THEN RAISE EXCEPTION 'message unavailable' USING ERRCODE='23514'; END IF;
  SELECT count(*) INTO n FROM "ChatAttachment" WHERE "messageId"=NEW."messageId" AND status<>'DELETED' AND id<>NEW.id;
  IF NEW.status<>'DELETED' AND n>=5 THEN RAISE EXCEPTION 'message attachment limit' USING ERRCODE='23514'; END IF;
 ELSE
  IF f.context<>'TASK' OR (f."taskId",f."workspaceId",f."ownerUserId",f."storageKey",f."originalName",f."observedBytes",f."verifiedMime") IS DISTINCT FROM (NEW."taskId",NEW."workspaceId",NEW."uploadedByUserId",NEW."objectKey",NEW."originalFilename",NEW."sizeBytes",NEW."mimeType") OR (NEW."deletedAt" IS NULL AND (f.state<>'READY' OR NEW."scanStatus"<>'CLEAN')) THEN RAISE EXCEPTION 'file task binding mismatch' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER file_chat_attachment_v36 BEFORE INSERT OR UPDATE ON "ChatAttachment" FOR EACH ROW EXECUTE FUNCTION file_attachment_v36();
CREATE TRIGGER file_task_attachment_v36 BEFORE INSERT OR UPDATE ON "TaskAttachment" FOR EACH ROW EXECUTE FUNCTION file_attachment_v36();
CREATE FUNCTION file_initial_ids_v36() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."initialFileIds" IS DISTINCT FROM OLD."initialFileIds" THEN RAISE EXCEPTION 'initial upload receipt immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER file_initial_ids_v36 BEFORE UPDATE ON "ChatMessage" FOR EACH ROW EXECUTE FUNCTION file_initial_ids_v36();

-- Versioned receipts retain their exact initial binding, even after soft deletion.
CREATE FUNCTION file_initial_bindings_v36() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF cardinality(NEW."initialFileIds")<>(SELECT count(DISTINCT value) FROM unnest(NEW."initialFileIds") value) OR EXISTS (SELECT 1 FROM unnest(NEW."initialFileIds") value WHERE NOT EXISTS (SELECT 1 FROM "ChatAttachment" a WHERE a."messageId"=NEW.id AND a."fileId"=value)) THEN RAISE EXCEPTION 'invalid initial file receipt' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER file_initial_bindings_v36 AFTER INSERT OR UPDATE ON "ChatMessage" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION file_initial_bindings_v36();
CREATE FUNCTION file_binding_delete_v36() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."fileId" IS NOT NULL THEN RAISE EXCEPTION 'managed binding is retained for history' USING ERRCODE='23514'; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER file_chat_binding_delete_v36 BEFORE DELETE ON "ChatAttachment" FOR EACH ROW EXECUTE FUNCTION file_binding_delete_v36();
CREATE TRIGGER file_task_binding_delete_v36 BEFORE DELETE ON "TaskAttachment" FOR EACH ROW EXECUTE FUNCTION file_binding_delete_v36();
-- Unbound DM upload ownership is structurally restricted to a conversation participant.
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_conversationId_ownerUserId_fkey" FOREIGN KEY ("conversationId","ownerUserId") REFERENCES "DirectConversationParticipant"("conversationId","userId") ON DELETE RESTRICT ON UPDATE RESTRICT;
COMMIT;
