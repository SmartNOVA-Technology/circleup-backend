BEGIN;
-- The approved PERSONAL boundary applies to all membership records, not just API responses.
CREATE FUNCTION guard_personal_membership() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ws "Workspace";
BEGIN
 SELECT * INTO ws FROM "Workspace" WHERE id=NEW."workspaceId" FOR SHARE;
 IF ws.kind='PERSONAL' AND NEW."userId"<>ws."ownerUserId" THEN
  RAISE EXCEPTION 'personal workspaces cannot have additional members' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER personal_membership_guard BEFORE INSERT OR UPDATE ON "WorkspaceMember" FOR EACH ROW EXECUTE FUNCTION guard_personal_membership();
CREATE UNIQUE INDEX workspace_one_pending_transfer ON "OwnershipTransfer" ("workspaceId") WHERE status='PENDING';
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT transfer_distinct_participants CHECK ("fromUserId"<>"toUserId"),
 ADD CONSTRAINT transfer_valid_times CHECK ("expiresAt">"initiatedAt" AND ("acceptedAt" IS NULL OR ("acceptedAt">="initiatedAt" AND "acceptedAt"<"expiresAt"))),
 ADD CONSTRAINT transfer_acceptance_pair CHECK ((status='ACCEPTED')=("acceptedAt" IS NOT NULL));
CREATE FUNCTION guard_ownership_transfer_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ws "Workspace";
BEGIN
 SELECT * INTO ws FROM "Workspace" WHERE id=NEW."workspaceId";
 IF ws.kind='PERSONAL' THEN RAISE EXCEPTION 'personal ownership is not transferable' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW."workspaceId",NEW."fromUserId",NEW."toUserId",NEW."initiatedAt",NEW."expiresAt") IS DISTINCT FROM (OLD.id,OLD."workspaceId",OLD."fromUserId",OLD."toUserId",OLD."initiatedAt",OLD."expiresAt") OR (OLD.status<>'PENDING' AND NEW IS DISTINCT FROM OLD) THEN
   RAISE EXCEPTION 'ownership transfer evidence is immutable' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ownership_transfer_history_guard BEFORE INSERT OR UPDATE ON "OwnershipTransfer" FOR EACH ROW EXECUTE FUNCTION guard_ownership_transfer_history();
-- BR-MEMBER-001: active work cannot be newly assigned/restored to a departed member.
-- Share-lock the membership so departure's member lock and cleanup cannot miss a late assignment.
CREATE FUNCTION guard_active_task_assignee() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE member_state "MembershipStatus";
BEGIN
 IF NEW."assigneeUserId" IS NOT NULL AND NEW."deletedAt" IS NULL AND NEW.status IN ('TODO','IN_PROGRESS') THEN
  SELECT status INTO member_state FROM "WorkspaceMember" WHERE "workspaceId"=NEW."workspaceId" AND "userId"=NEW."assigneeUserId" FOR SHARE;
  -- Missing membership remains the existing composite-FK error; a removed historical row is rejected here.
  IF FOUND AND member_state<>'ACTIVE' THEN RAISE EXCEPTION 'active task assignee must be an active member' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_active_assignee_guard BEFORE INSERT OR UPDATE ON "Task" FOR EACH ROW EXECUTE FUNCTION guard_active_task_assignee();
COMMIT;
