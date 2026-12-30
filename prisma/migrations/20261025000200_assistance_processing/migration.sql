BEGIN;
ALTER TABLE "Task" ADD COLUMN "everAssigned" BOOLEAN;
ALTER TABLE "Task" ALTER COLUMN "everAssigned" SET DEFAULT false;
-- No backfill rewrites frozen tasks. Existing assignees and audit evidence are checked
-- by the API, and the trigger retains observed assignments on every subsequent update.
ALTER TABLE "TaskAssistanceRequest" ADD COLUMN "remindedAt" TIMESTAMPTZ(3);
CREATE FUNCTION guard_assignment_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD."assigneeUserId" IS NOT NULL THEN NEW."everAssigned" := true; END IF;
  IF OLD."everAssigned" IS TRUE AND NEW."everAssigned" IS DISTINCT FROM TRUE THEN
   RAISE EXCEPTION 'assignment history cannot be cleared' USING ERRCODE='23514';
  END IF;
  IF OLD."everAssigned" IS NULL AND NEW."everAssigned" IS FALSE THEN
   RAISE EXCEPTION 'unknown legacy assignment history cannot be fabricated' USING ERRCODE='23514';
  END IF;
  IF (OLD."everAssigned" IS DISTINCT FROM FALSE OR OLD."assigneeUserId" IS NOT NULL) AND NEW."assignmentSource"='VOLUNTEERED' AND NEW."assigneeUserId" IS DISTINCT FROM OLD."assigneeUserId" THEN
   RAISE EXCEPTION 'previously assigned tasks cannot be volunteered' USING ERRCODE='23514';
  END IF;
 END IF;
 IF NEW."assigneeUserId" IS NOT NULL THEN NEW."everAssigned" := true; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_assignment_history_guard BEFORE INSERT OR UPDATE ON "Task" FOR EACH ROW EXECUTE FUNCTION guard_assignment_history();
COMMIT;
