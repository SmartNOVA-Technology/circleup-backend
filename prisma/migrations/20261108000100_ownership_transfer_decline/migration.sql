-- CU-BE-OWNERSHIP-DECLINE-001: additive enum extension, no row backfill.
-- The existing pending partial index and all FK/CHECK/trigger identities remain intact.
-- Text comparison avoids using an uncommitted new enum label in the migration transaction.
ALTER TYPE "TransferStatus" ADD VALUE 'DECLINED';
CREATE OR REPLACE FUNCTION guard_ownership_transfer_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ws "Workspace";
BEGIN
 IF TG_OP='DELETE' THEN
  RAISE EXCEPTION 'declined ownership history is immutable' USING ERRCODE='23514';
 END IF;
 SELECT * INTO ws FROM "Workspace" WHERE id=NEW."workspaceId";
 IF ws.kind='PERSONAL' THEN RAISE EXCEPTION 'personal ownership is not transferable' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW."workspaceId",NEW."fromUserId",NEW."toUserId",NEW."initiatedAt",NEW."expiresAt") IS DISTINCT FROM (OLD.id,OLD."workspaceId",OLD."fromUserId",OLD."toUserId",OLD."initiatedAt",OLD."expiresAt") OR (OLD.status<>'PENDING' AND NEW IS DISTINCT FROM OLD) THEN
   RAISE EXCEPTION 'ownership transfer evidence is immutable' USING ERRCODE='23514';
  END IF;
 END IF;
 -- DECLINED is decision history, never an ownership mutation or a synthetic insert.
 IF NEW.status::text='DECLINED' THEN
  IF TG_OP='INSERT' THEN
   RAISE EXCEPTION 'decline requires a pending request' USING ERRCODE='23514';
  END IF;
  IF OLD.status::text='PENDING' THEN
   PERFORM pg_advisory_xact_lock(hashtextextended('workspace:' || NEW."workspaceId"::text,0));
   SELECT * INTO ws FROM "Workspace" WHERE id=NEW."workspaceId" FOR UPDATE;
   IF ws.kind NOT IN ('GROUP','BUSINESS') OR ws.status<>'ACTIVE' OR ws."ownerUserId"<>NEW."fromUserId" THEN
    RAISE EXCEPTION 'invalid ownership decline context' USING ERRCODE='23514';
   END IF;
   PERFORM 1 FROM "WorkspaceMember" WHERE "workspaceId"=NEW."workspaceId" AND "userId"=NEW."fromUserId" AND status='ACTIVE' AND role='OWNER' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'invalid ownership decline owner' USING ERRCODE='23514'; END IF;
   PERFORM 1 FROM "WorkspaceMember" WHERE "workspaceId"=NEW."workspaceId" AND "userId"=NEW."toUserId" AND status='ACTIVE' AND role IN ('ADMIN','MEMBER') FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'ineligible ownership decline recipient' USING ERRCODE='23514'; END IF;
   PERFORM 1 FROM "User" WHERE id=NEW."toUserId" AND status='ACTIVE' AND "emailVerifiedAt" IS NOT NULL AND "deletedAt" IS NULL FOR SHARE;
   IF NOT FOUND OR NEW."expiresAt"<=clock_timestamp() THEN
    RAISE EXCEPTION 'ineligible or expired ownership decline' USING ERRCODE='23514';
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
-- Protect only the newly approved decline evidence; historical delete semantics are unchanged.
CREATE TRIGGER ownership_declined_delete_guard BEFORE DELETE ON "OwnershipTransfer"
 FOR EACH ROW WHEN (OLD.status::text='DECLINED') EXECUTE FUNCTION guard_ownership_transfer_history();
