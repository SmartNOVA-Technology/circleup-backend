BEGIN;
-- Intentionally NULL for legacy completed rows: no historical completion time is inferred.
ALTER TABLE "Task" ADD COLUMN "completedAt" TIMESTAMPTZ(3);
ALTER TABLE "Task" ADD CONSTRAINT task_completion_only_when_completed
 CHECK ("completedAt" IS NULL OR status='COMPLETED');
-- Database backstop for transitions, including direct writes. Existing COMPLETED/NULL rows
-- remain valid until reopened; ordinary historical updates never fabricate completion evidence.
CREATE FUNCTION guard_task_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.status='COMPLETED' THEN NEW."completedAt" := clock_timestamp();
  ELSE NEW."completedAt" := NULL; END IF;
 ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
  IF NEW.status='COMPLETED' THEN NEW."completedAt" := clock_timestamp();
  ELSE NEW."completedAt" := NULL; END IF;
 ELSIF NEW."completedAt" IS DISTINCT FROM OLD."completedAt" THEN
  RAISE EXCEPTION 'completion evidence requires a status transition' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_completion_guard BEFORE INSERT OR UPDATE ON "Task"
 FOR EACH ROW EXECUTE FUNCTION guard_task_completion();
COMMIT;
