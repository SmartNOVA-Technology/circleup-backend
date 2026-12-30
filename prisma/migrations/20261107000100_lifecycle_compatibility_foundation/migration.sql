BEGIN;
ALTER TABLE public."User"
  ADD COLUMN "lifecycleVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "authorizationGeneration" BIGINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT a201_user_foundation_zero
    CHECK ("lifecycleVersion" = 0 AND "authorizationGeneration" = 0);
ALTER TABLE public."Workspace"
  ADD COLUMN "authorizationGeneration" BIGINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT a201_workspace_foundation_zero
    CHECK ("authorizationGeneration" = 0);
COMMIT;
