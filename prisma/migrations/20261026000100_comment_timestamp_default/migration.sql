-- Preserve transaction-time anchoring while preventing precision-3 rounding
-- from placing a native default ahead of the microsecond insert guard.
-- Existing rows and all insert/edit guards remain unchanged.
BEGIN;
ALTER TABLE "TaskComment"
  ALTER COLUMN "createdAt"
  SET DEFAULT date_trunc('milliseconds', CURRENT_TIMESTAMP);
COMMIT;
