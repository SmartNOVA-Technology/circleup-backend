-- CreateEnum
CREATE TYPE "ModerationCaseKind" AS ENUM ('WORKSPACE_CHAT', 'DIRECT_MESSAGE', 'TASK_COMMENT');

-- CreateEnum
CREATE TYPE "ModerationCaseState" AS ENUM ('OPEN', 'ESCALATED', 'RESOLVED', 'APPEALED');

-- CreateEnum
CREATE TYPE "ModerationAction" AS ENUM ('NO_CHANGE', 'HIDE', 'UNHIDE', 'DISMISS', 'RESOLVE', 'ESCALATE', 'REOPEN', 'UPHOLD');

-- CreateEnum
CREATE TYPE "AppealParty" AS ENUM ('AUTHOR', 'REPORTER');

-- CreateEnum
CREATE TYPE "AppealState" AS ENUM ('PENDING', 'UPHELD', 'REVERSED');

-- AlterTable
ALTER TABLE "TaskComment" ADD COLUMN     "clientCommentId" VARCHAR(128),
ADD COLUMN     "editedAt" TIMESTAMPTZ(3),
ADD COLUMN     "initialFileIds" UUID[] DEFAULT ARRAY[]::UUID[],
ADD COLUMN     "moderatedAt" TIMESTAMPTZ(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "TaskAttachment" ADD COLUMN     "commentId" UUID;

-- AlterTable
ALTER TABLE "ChatMessageReport" ADD COLUMN     "reportedVersion" INTEGER;

-- CreateTable
CREATE TABLE "TaskCommentRevision" (
    "id" UUID NOT NULL,
    "commentId" UUID NOT NULL,
    "editedByUserId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "previousBody" TEXT NOT NULL,
    "newBody" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskCommentRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskCommentReport" (
    "id" UUID NOT NULL,
    "commentId" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "reporterUserId" UUID NOT NULL,
    "reportedVersion" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskCommentReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModerationCase" (
    "id" UUID NOT NULL,
    "kind" "ModerationCaseKind" NOT NULL,
    "messageReportId" UUID,
    "commentReportId" UUID,
    "reporterUserId" UUID NOT NULL,
    "subjectUserId" UUID NOT NULL,
    "workspaceId" UUID,
    "status" "ModerationCaseState" NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ModerationCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModerationDecision" (
    "id" UUID NOT NULL,
    "caseVersionBefore" INTEGER NOT NULL,
    "caseId" UUID NOT NULL,
    "action" "ModerationAction" NOT NULL,
    "actorStaffId" UUID,
    "actorUserId" UUID,
    "purposeCode" VARCHAR(100) NOT NULL,
    "rationale" TEXT NOT NULL,
    "clientDecisionId" UUID NOT NULL,
    "originalDecisionId" UUID,
    "beforeStatus" "ChatMessageStatus",
    "afterStatus" "ChatMessageStatus",
    "targetVersionBefore" INTEGER,
    "targetVersionAfter" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModerationDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModerationAppeal" (
    "id" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "originalDecisionId" UUID NOT NULL,
    "appellantUserId" UUID NOT NULL,
    "party" "AppealParty" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "AppealState" NOT NULL DEFAULT 'PENDING',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMPTZ(3),
    "assignedReviewerStaffId" UUID,
    "reviewerStaffId" UUID,
    "resolutionDecisionId" UUID,

    CONSTRAINT "ModerationAppeal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TaskCommentRevision_commentId_version_key" ON "TaskCommentRevision"("commentId", "version");

-- CreateIndex
CREATE INDEX "TaskCommentReport_commentId_status_idx" ON "TaskCommentReport"("commentId", "status");

-- CreateIndex
CREATE INDEX "TaskCommentReport_reporterUserId_createdAt_idx" ON "TaskCommentReport"("reporterUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ModerationCase_messageReportId_key" ON "ModerationCase"("messageReportId");

-- CreateIndex
CREATE UNIQUE INDEX "ModerationCase_commentReportId_key" ON "ModerationCase"("commentReportId");

-- CreateIndex
CREATE INDEX "ModerationCase_status_createdAt_id_idx" ON "ModerationCase"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "ModerationCase_reporterUserId_createdAt_idx" ON "ModerationCase"("reporterUserId", "createdAt");

-- CreateIndex
CREATE INDEX "ModerationCase_subjectUserId_createdAt_idx" ON "ModerationCase"("subjectUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ModerationDecision_clientDecisionId_key" ON "ModerationDecision"("clientDecisionId");

-- CreateIndex
CREATE INDEX "ModerationDecision_caseId_createdAt_id_idx" ON "ModerationDecision"("caseId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ModerationAppeal_resolutionDecisionId_key" ON "ModerationAppeal"("resolutionDecisionId");

-- CreateIndex
CREATE INDEX "ModerationAppeal_caseId_status_createdAt_idx" ON "ModerationAppeal"("caseId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ModerationAppeal_originalDecisionId_appellantUserId_party_key" ON "ModerationAppeal"("originalDecisionId", "appellantUserId", "party");

-- CreateIndex
CREATE UNIQUE INDEX "TaskComment_id_workspaceId_key" ON "TaskComment"("id", "workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskComment_id_taskId_workspaceId_key" ON "TaskComment"("id", "taskId", "workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskComment_authorUserId_clientCommentId_key" ON "TaskComment"("authorUserId", "clientCommentId");

-- AddForeignKey
ALTER TABLE "TaskAttachment" ADD CONSTRAINT "TaskAttachment_commentId_taskId_workspaceId_fkey" FOREIGN KEY ("commentId", "taskId", "workspaceId") REFERENCES "TaskComment"("id", "taskId", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCommentRevision" ADD CONSTRAINT "TaskCommentRevision_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "TaskComment"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCommentRevision" ADD CONSTRAINT "TaskCommentRevision_editedByUserId_fkey" FOREIGN KEY ("editedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCommentReport" ADD CONSTRAINT "TaskCommentReport_commentId_workspaceId_fkey" FOREIGN KEY ("commentId", "workspaceId") REFERENCES "TaskComment"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCommentReport" ADD CONSTRAINT "TaskCommentReport_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationCase" ADD CONSTRAINT "ModerationCase_messageReportId_fkey" FOREIGN KEY ("messageReportId") REFERENCES "ChatMessageReport"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationCase" ADD CONSTRAINT "ModerationCase_commentReportId_fkey" FOREIGN KEY ("commentReportId") REFERENCES "TaskCommentReport"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationCase" ADD CONSTRAINT "ModerationCase_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationCase" ADD CONSTRAINT "ModerationCase_subjectUserId_fkey" FOREIGN KEY ("subjectUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationCase" ADD CONSTRAINT "ModerationCase_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ModerationCase"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_actorStaffId_fkey" FOREIGN KEY ("actorStaffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_originalDecisionId_fkey" FOREIGN KEY ("originalDecisionId") REFERENCES "ModerationDecision"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT "ModerationAppeal_assignedReviewerStaffId_fkey" FOREIGN KEY ("assignedReviewerStaffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT "ModerationAppeal_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ModerationCase"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT "ModerationAppeal_originalDecisionId_fkey" FOREIGN KEY ("originalDecisionId") REFERENCES "ModerationDecision"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT "ModerationAppeal_appellantUserId_fkey" FOREIGN KEY ("appellantUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT "ModerationAppeal_reviewerStaffId_fkey" FOREIGN KEY ("reviewerStaffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT "ModerationAppeal_resolutionDecisionId_fkey" FOREIGN KEY ("resolutionDecisionId") REFERENCES "ModerationDecision"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- CU-BE-013 reviewed SQL-only integrity. Existing ten migrations stay immutable.
-- No source content, legacy report version or edit history is fabricated/backfilled.
CREATE FUNCTION cu013_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable moderation history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER cu013_comment_revision_immutable BEFORE UPDATE OR DELETE ON "TaskCommentRevision" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
CREATE TRIGGER cu013_decision_immutable BEFORE UPDATE OR DELETE ON "ModerationDecision" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
CREATE TRIGGER cu013_comment_no_delete BEFORE DELETE ON "TaskComment" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
CREATE TRIGGER cu013_case_no_delete BEFORE DELETE ON "ModerationCase" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
CREATE TRIGGER cu013_appeal_no_delete BEFORE DELETE ON "ModerationAppeal" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
CREATE TRIGGER cu013_chat_report_no_delete BEFORE DELETE ON "ChatMessageReport" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
CREATE TRIGGER cu013_comment_report_no_delete BEFORE DELETE ON "TaskCommentReport" FOR EACH ROW EXECUTE FUNCTION cu013_immutable();
ALTER TABLE "TaskComment" ADD CONSTRAINT cu013_comment_version CHECK(version>=1), ADD CONSTRAINT cu013_comment_body CHECK(char_length(body) BETWEEN 1 AND 4000), ADD CONSTRAINT cu013_initial_files CHECK(cardinality("initialFileIds")<=1000);
ALTER TABLE "ChatMessageReport" ADD CONSTRAINT cu013_message_report_version CHECK("reportedVersion" IS NULL OR "reportedVersion">0);
ALTER TABLE "TaskCommentReport" ADD CONSTRAINT cu013_comment_report_version CHECK("reportedVersion">0), ADD CONSTRAINT cu013_comment_report_status CHECK(status IN ('OPEN','CLOSED')), ADD CONSTRAINT cu013_comment_report_reason CHECK(char_length(reason) BETWEEN 1 AND 500);
CREATE UNIQUE INDEX cu013_comment_open_report ON "TaskCommentReport"("commentId","reporterUserId") WHERE status='OPEN';
ALTER TABLE "ModerationCase" ADD CONSTRAINT cu013_case_version CHECK(version>=1), ADD CONSTRAINT cu013_case_source CHECK((kind='TASK_COMMENT' AND "commentReportId" IS NOT NULL AND "messageReportId" IS NULL AND "workspaceId" IS NOT NULL) OR (kind IN ('WORKSPACE_CHAT','DIRECT_MESSAGE') AND "messageReportId" IS NOT NULL AND "commentReportId" IS NULL AND ((kind='WORKSPACE_CHAT' AND "workspaceId" IS NOT NULL) OR (kind='DIRECT_MESSAGE' AND "workspaceId" IS NULL))));
ALTER TABLE "ModerationDecision" ADD CONSTRAINT cu013_decision_actor CHECK(("actorStaffId" IS NOT NULL)::int+("actorUserId" IS NOT NULL)::int=1), ADD CONSTRAINT cu013_decision_reason CHECK(char_length(rationale) BETWEEN 1 AND 4000), ADD CONSTRAINT cu013_decision_target CHECK((action IN ('HIDE','UNHIDE') AND "targetVersionBefore">0 AND "targetVersionAfter"="targetVersionBefore"+1 AND ((action='HIDE' AND "beforeStatus"='ACTIVE' AND "afterStatus"='MODERATED') OR (action='UNHIDE' AND "beforeStatus"='MODERATED' AND "afterStatus"='ACTIVE'))) OR (action NOT IN ('HIDE','UNHIDE') AND "targetVersionBefore" IS NULL AND "targetVersionAfter" IS NULL AND "beforeStatus" IS NULL AND "afterStatus" IS NULL));
-- CHECK must explicitly reject NULL fields: PostgreSQL treats unknown as success.
ALTER TABLE "ModerationDecision" ADD CONSTRAINT cu013_content_decision_fields CHECK(action NOT IN ('HIDE','UNHIDE') OR ("targetVersionBefore" IS NOT NULL AND "targetVersionAfter" IS NOT NULL AND "beforeStatus" IS NOT NULL AND "afterStatus" IS NOT NULL));
ALTER TABLE "ModerationAppeal" ADD CONSTRAINT cu013_appeal_version CHECK(version>=1), ADD CONSTRAINT cu013_appeal_reason CHECK(char_length(reason) BETWEEN 1 AND 4000), ADD CONSTRAINT cu013_appeal_resolution CHECK((status='PENDING' AND "resolvedAt" IS NULL AND "reviewerStaffId" IS NULL AND "resolutionDecisionId" IS NULL) OR (status<>'PENDING' AND "resolvedAt" IS NOT NULL AND "reviewerStaffId" IS NOT NULL AND "resolutionDecisionId" IS NOT NULL AND "assignedReviewerStaffId"="reviewerStaffId" AND "resolvedAt">="createdAt"));

CREATE FUNCTION cu013_comment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.version<>1 OR NEW."createdAt">clock_timestamp() OR NEW."editedAt" IS NOT NULL OR NEW."moderatedAt" IS NOT NULL OR NEW."deletedAt" IS NOT NULL THEN RAISE EXCEPTION 'invalid initial discussion state' USING ERRCODE='23514'; END IF;
 ELSE
  IF (NEW.id,NEW."workspaceId",NEW."taskId",NEW."authorUserId",NEW."createdAt",NEW."clientCommentId",NEW."initialFileIds") IS DISTINCT FROM (OLD.id,OLD."workspaceId",OLD."taskId",OLD."authorUserId",OLD."createdAt",OLD."clientCommentId",OLD."initialFileIds") OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'discussion identity or version conflict' USING ERRCODE='23514'; END IF;
  IF OLD."deletedAt" IS NOT NULL AND (NEW.body,NEW."deletedAt",NEW."deletedById",NEW."moderatedAt",NEW."editedAt") IS DISTINCT FROM (OLD.body,OLD."deletedAt",OLD."deletedById",OLD."moderatedAt",OLD."editedAt") THEN RAISE EXCEPTION 'deleted discussion is immutable' USING ERRCODE='23514'; END IF;
  IF NEW."editedAt" IS DISTINCT FROM OLD."editedAt" AND (OLD."deletedAt" IS NOT NULL OR OLD."moderatedAt" IS NOT NULL OR clock_timestamp()>=OLD."createdAt"+interval '15 minutes' OR NEW."editedAt" IS NULL OR NEW."editedAt"<OLD."createdAt" OR NEW."editedAt">clock_timestamp()) THEN RAISE EXCEPTION 'edit deadline or version conflict' USING ERRCODE='23514';END IF;
  IF NEW.body IS DISTINCT FROM OLD.body THEN
   IF OLD."deletedAt" IS NOT NULL OR OLD."moderatedAt" IS NOT NULL OR clock_timestamp()>=OLD."createdAt"+interval '15 minutes' OR NEW."editedAt" IS NULL OR NEW."editedAt"<OLD."createdAt" OR NEW."editedAt">clock_timestamp() OR NOT EXISTS(SELECT 1 FROM "TaskCommentRevision" r WHERE r."commentId"=OLD.id AND r.version=OLD.version AND r."previousBody"=OLD.body AND r."newBody"=NEW.body AND r."editedByUserId"=OLD."authorUserId") THEN RAISE EXCEPTION 'edit deadline or version conflict' USING ERRCODE='23514'; END IF;
  END IF;
  IF OLD."deletedAt" IS NULL AND NEW."deletedAt" IS NOT NULL AND (NEW."deletedById" IS DISTINCT FROM OLD."authorUserId" OR NEW."deletedAt">clock_timestamp()) THEN RAISE EXCEPTION 'author deletion required' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cu013_comment_state BEFORE INSERT OR UPDATE ON "TaskComment" FOR EACH ROW EXECUTE FUNCTION cu013_comment_guard();
CREATE FUNCTION cu013_revision_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c "TaskComment";
BEGIN SELECT * INTO c FROM "TaskComment" WHERE id=NEW."commentId";
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.version<>c.version OR NEW."editedByUserId"<>c."authorUserId" OR NEW."previousBody"<>c.body OR NEW."newBody"=c.body OR c."deletedAt" IS NOT NULL OR c."moderatedAt" IS NOT NULL OR clock_timestamp()>=c."createdAt"+interval '15 minutes' THEN RAISE EXCEPTION 'invalid discussion revision' USING ERRCODE='23514'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER cu013_revision_state BEFORE INSERT ON "TaskCommentRevision" FOR EACH ROW EXECUTE FUNCTION cu013_revision_guard();
CREATE FUNCTION cu013_report_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE current_version int;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF to_jsonb(NEW)-'status' IS DISTINCT FROM to_jsonb(OLD)-'status' THEN RAISE EXCEPTION 'report identity and version immutable' USING ERRCODE='23514'; END IF;
 ELSE
  IF TG_TABLE_NAME='ChatMessageReport' THEN SELECT version INTO current_version FROM "ChatMessage" WHERE id=NEW."messageId";
  ELSE SELECT version INTO current_version FROM "TaskComment" WHERE id=NEW."commentId" AND "workspaceId"=NEW."workspaceId"; END IF;
  IF current_version IS NOT NULL AND (NEW."reportedVersion" IS NULL OR NEW."reportedVersion"<>current_version) THEN RAISE EXCEPTION 'report must reference current content version' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER cu013_chat_report_state BEFORE INSERT OR UPDATE ON "ChatMessageReport" FOR EACH ROW EXECUTE FUNCTION cu013_report_guard();
CREATE TRIGGER cu013_task_report_state BEFORE INSERT OR UPDATE ON "TaskCommentReport" FOR EACH ROW EXECUTE FUNCTION cu013_report_guard();

CREATE FUNCTION cu013_comment_file_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c "TaskComment";
BEGIN
 IF TG_OP='UPDATE' AND OLD."commentId" IS NOT NULL AND NEW."commentId" IS DISTINCT FROM OLD."commentId" THEN RAISE EXCEPTION 'discussion file association immutable' USING ERRCODE='23514'; END IF;
 IF NEW."commentId" IS NOT NULL THEN
  SELECT * INTO c FROM "TaskComment" WHERE id=NEW."commentId";
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF (c."taskId",c."workspaceId",c."authorUserId") IS DISTINCT FROM (NEW."taskId",NEW."workspaceId",NEW."uploadedByUserId") THEN RAISE EXCEPTION 'discussion file scope or uploader mismatch' USING ERRCODE='23514'; END IF;
  IF TG_OP='INSERT' OR OLD."commentId" IS NULL THEN
   IF c."deletedAt" IS NOT NULL OR c."moderatedAt" IS NOT NULL THEN RAISE EXCEPTION 'discussion unavailable' USING ERRCODE='23514'; END IF;
  END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER cu013_comment_file_state BEFORE INSERT OR UPDATE ON "TaskAttachment" FOR EACH ROW EXECUTE FUNCTION cu013_comment_file_guard();
CREATE FUNCTION cu013_comment_receipt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF cardinality(NEW."initialFileIds")<>(SELECT count(DISTINCT f) FROM unnest(NEW."initialFileIds") f) OR EXISTS(SELECT 1 FROM unnest(NEW."initialFileIds") f WHERE NOT EXISTS(SELECT 1 FROM "TaskAttachment" a WHERE a."fileId"=f AND a."commentId"=NEW.id AND a."taskId"=NEW."taskId" AND a."workspaceId"=NEW."workspaceId")) THEN RAISE EXCEPTION 'initial discussion file receipt mismatch' USING ERRCODE='23514'; END IF;RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER cu013_comment_receipt AFTER INSERT ON "TaskComment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cu013_comment_receipt_guard();

CREATE FUNCTION cu013_case_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE reporter uuid; subject uuid; ws uuid; expected_kind "ModerationCaseKind";
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.kind,NEW."messageReportId",NEW."commentReportId",NEW."reporterUserId",NEW."subjectUserId",NEW."workspaceId",NEW."createdAt") IS DISTINCT FROM (OLD.id,OLD.kind,OLD."messageReportId",OLD."commentReportId",OLD."reporterUserId",OLD."subjectUserId",OLD."workspaceId",OLD."createdAt") OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'case identity or version conflict' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.version<>1 OR NEW.status<>'OPEN' THEN RAISE EXCEPTION 'invalid initial case version' USING ERRCODE='23514'; END IF;
  IF NEW."messageReportId" IS NOT NULL THEN SELECT r."reporterId",m."senderId",m."workspaceId",CASE WHEN m."conversationId" IS NOT NULL THEN 'DIRECT_MESSAGE'::"ModerationCaseKind" ELSE 'WORKSPACE_CHAT'::"ModerationCaseKind" END INTO reporter,subject,ws,expected_kind FROM "ChatMessageReport" r JOIN "ChatMessage" m ON m.id=r."messageId" WHERE r.id=NEW."messageReportId";
  ELSE SELECT r."reporterUserId",c."authorUserId",c."workspaceId",'TASK_COMMENT'::"ModerationCaseKind" INTO reporter,subject,ws,expected_kind FROM "TaskCommentReport" r JOIN "TaskComment" c ON c.id=r."commentId" AND c."workspaceId"=r."workspaceId" WHERE r.id=NEW."commentReportId"; END IF;
  IF reporter IS NOT NULL AND (NEW."reporterUserId",NEW."subjectUserId",NEW."workspaceId",NEW.kind) IS DISTINCT FROM(reporter,subject,ws,expected_kind) THEN RAISE EXCEPTION 'case source identity mismatch' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER cu013_case_state BEFORE INSERT OR UPDATE ON "ModerationCase" FOR EACH ROW EXECUTE FUNCTION cu013_case_guard();
CREATE FUNCTION cu013_decision_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c "ModerationCase"; original "ModerationDecision"; current_version int; current_status "ChatMessageStatus";
BEGIN
 SELECT * INTO c FROM "ModerationCase" WHERE id=NEW."caseId";IF NOT FOUND THEN RETURN NEW;END IF;
 IF NEW."caseVersionBefore"<>c.version THEN RAISE EXCEPTION 'decision case version mismatch' USING ERRCODE='23514';END IF;
 IF NEW."originalDecisionId" IS NOT NULL THEN SELECT * INTO original FROM "ModerationDecision" WHERE id=NEW."originalDecisionId";IF FOUND AND original."caseId"<>NEW."caseId" THEN RAISE EXCEPTION 'cross-case reversal forbidden' USING ERRCODE='23514';END IF;END IF;
 IF NEW."actorUserId" IS NOT NULL THEN
  IF c.kind<>'WORKSPACE_CHAT' OR NEW.action NOT IN ('HIDE','UNHIDE','RESOLVE','NO_CHANGE') OR NOT EXISTS(SELECT 1 FROM "WorkspaceMember" m WHERE m."workspaceId"=c."workspaceId" AND m."userId"=NEW."actorUserId" AND m.status='ACTIVE' AND m.role IN ('OWNER','ADMIN')) THEN RAISE EXCEPTION 'workspace decision scope denied' USING ERRCODE='23514';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM "ManagementStaff" s WHERE s.id=NEW."actorStaffId" AND s.status='ACTIVE' AND s."emailVerifiedAt" IS NOT NULL AND s."mfaEnrolledAt" IS NOT NULL AND NOT s."mustChangePassword" AND s."disabledAt" IS NULL AND (s.role IN ('SUPER_ADMIN','ADMIN') OR (s.role='CUSTOMER_SERVICE' AND NEW.action='ESCALATE'))) THEN RAISE EXCEPTION 'staff decision role denied' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW.action IN ('HIDE','UNHIDE') THEN
  IF c.kind='TASK_COMMENT' THEN SELECT t.version,CASE WHEN t."deletedAt" IS NOT NULL THEN 'DELETED'::"ChatMessageStatus" WHEN t."moderatedAt" IS NOT NULL THEN 'MODERATED'::"ChatMessageStatus" ELSE 'ACTIVE'::"ChatMessageStatus" END INTO current_version,current_status FROM "TaskCommentReport" r JOIN "TaskComment" t ON t.id=r."commentId" WHERE r.id=c."commentReportId";
  ELSE SELECT m.version,m.status INTO current_version,current_status FROM "ChatMessageReport" r JOIN "ChatMessage" m ON m.id=r."messageId" WHERE r.id=c."messageReportId";END IF;
  IF current_version IS DISTINCT FROM NEW."targetVersionAfter" OR current_status IS DISTINCT FROM NEW."afterStatus" THEN RAISE EXCEPTION 'decision content version mismatch' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER cu013_decision_state BEFORE INSERT ON "ModerationDecision" FOR EACH ROW EXECUTE FUNCTION cu013_decision_guard();
CREATE FUNCTION cu013_comment_moderation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW."moderatedAt" IS DISTINCT FROM OLD."moderatedAt" AND NOT EXISTS(SELECT 1 FROM "ModerationDecision" d JOIN "ModerationCase" c ON c.id=d."caseId" JOIN "TaskCommentReport" r ON r.id=c."commentReportId" WHERE r."commentId"=NEW.id AND d."targetVersionBefore"=OLD.version AND d."targetVersionAfter"=NEW.version AND d.action=CASE WHEN NEW."moderatedAt" IS NULL THEN 'UNHIDE'::"ModerationAction" ELSE 'HIDE'::"ModerationAction" END) THEN RAISE EXCEPTION 'discussion moderation requires decision history' USING ERRCODE='23514';END IF;RETURN NULL;END $$;
CREATE CONSTRAINT TRIGGER cu013_comment_moderation AFTER UPDATE ON "TaskComment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cu013_comment_moderation_guard();

CREATE FUNCTION cu013_appeal_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c "ModerationCase"; d "ModerationDecision"; resolution "ModerationDecision";
BEGIN
 SELECT * INTO c FROM "ModerationCase" WHERE id=NEW."caseId";SELECT * INTO d FROM "ModerationDecision" WHERE id=NEW."originalDecisionId";
 IF d.id IS NOT NULL AND c.id IS NOT NULL THEN
  IF d."caseId"<>c.id OR (NEW.party='AUTHOR' AND (NEW."appellantUserId"<>c."subjectUserId" OR d.action NOT IN ('HIDE','UNHIDE'))) OR (NEW.party='REPORTER' AND (NEW."appellantUserId"<>c."reporterUserId" OR d.action NOT IN ('HIDE','UNHIDE','DISMISS','RESOLVE'))) THEN RAISE EXCEPTION 'appeal party or decision scope denied' USING ERRCODE='23514';END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.status<>'PENDING' OR (NEW.id,NEW."caseId",NEW."originalDecisionId",NEW."appellantUserId",NEW.party,NEW.reason,NEW."createdAt") IS DISTINCT FROM(OLD.id,OLD."caseId",OLD."originalDecisionId",OLD."appellantUserId",OLD.party,OLD.reason,OLD."createdAt") OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'appeal identity or version conflict' USING ERRCODE='23514';END IF;
 ELSE IF NEW.status<>'PENDING' OR NEW.version<>1 THEN RAISE EXCEPTION 'invalid initial appeal' USING ERRCODE='23514';END IF;END IF;
 IF NEW."assignedReviewerStaffId" IS NOT NULL THEN
  IF NEW."assignedReviewerStaffId"=d."actorStaffId" OR NOT EXISTS(SELECT 1 FROM "ManagementStaff" s WHERE s.id=NEW."assignedReviewerStaffId" AND s.status='ACTIVE' AND s.role IN ('SUPER_ADMIN','ADMIN') AND s."emailVerifiedAt" IS NOT NULL AND s."mfaEnrolledAt" IS NOT NULL AND NOT s."mustChangePassword" AND s."disabledAt" IS NULL) THEN RAISE EXCEPTION 'independent authorized appeal reviewer required' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW.status<>'PENDING' THEN
  SELECT * INTO resolution FROM "ModerationDecision" WHERE id=NEW."resolutionDecisionId";
  IF NEW."assignedReviewerStaffId" IS NULL OR resolution.id IS NULL OR resolution."caseId"<>NEW."caseId" OR resolution."originalDecisionId" IS DISTINCT FROM NEW."originalDecisionId" OR resolution."actorStaffId" IS DISTINCT FROM NEW."reviewerStaffId" OR NEW."reviewerStaffId"=d."actorStaffId" OR (NEW.status='UPHELD' AND resolution.action<>'UPHOLD') OR (NEW.status='REVERSED' AND (resolution.action NOT IN ('HIDE','UNHIDE','REOPEN') OR resolution.action IS DISTINCT FROM CASE WHEN NEW.party='AUTHOR' THEN CASE WHEN d.action='HIDE' THEN 'UNHIDE'::"ModerationAction" ELSE 'HIDE'::"ModerationAction" END ELSE CASE WHEN d.action='UNHIDE' THEN 'HIDE'::"ModerationAction" ELSE 'REOPEN'::"ModerationAction" END END)) THEN RAISE EXCEPTION 'appeal resolution identity or outcome mismatch' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER cu013_appeal_state BEFORE INSERT OR UPDATE ON "ModerationAppeal" FOR EACH ROW EXECUTE FUNCTION cu013_appeal_guard();

-- Required immutable creation receipt; nullable PostgreSQL arrays are not valid receipts.
ALTER TABLE "TaskComment" ALTER COLUMN "initialFileIds" SET NOT NULL;

ALTER TABLE "ModerationDecision" ADD CONSTRAINT cu013_decision_case_version CHECK("caseVersionBefore">0);
