BEGIN;
-- CreateTable
CREATE TABLE "AuthRateLimit" (
    "bucketKey" CHAR(64) NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AuthRateLimit_pkey" PRIMARY KEY ("bucketKey")
);

-- CreateIndex
CREATE INDEX "AuthRateLimit_expiresAt_idx" ON "AuthRateLimit"("expiresAt");

-- Activation retries and concurrent verification must never duplicate a personal workspace.
CREATE UNIQUE INDEX workspace_one_personal_per_customer ON "Workspace" ("ownerUserId") WHERE kind = 'PERSONAL';
ALTER TABLE "AuthRateLimit" ADD CONSTRAINT auth_rate_positive CHECK (hits > 0);
-- Consumed/revoked tokens and rotated/revoked sessions retain one-way security evidence.
CREATE FUNCTION guard_customer_action_token() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id, NEW."userId", NEW.purpose, NEW."tokenHash", NEW."expiresAt") IS DISTINCT FROM (OLD.id, OLD."userId", OLD.purpose, OLD."tokenHash", OLD."expiresAt")
 OR (OLD."consumedAt" IS NOT NULL AND NEW."consumedAt" IS DISTINCT FROM OLD."consumedAt")
 OR (OLD."revokedAt" IS NOT NULL AND NEW."revokedAt" IS DISTINCT FROM OLD."revokedAt") THEN
  RAISE EXCEPTION 'customer action token evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER customer_action_token_guard BEFORE UPDATE ON "AuthToken" FOR EACH ROW EXECUTE FUNCTION guard_customer_action_token();
CREATE FUNCTION guard_customer_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id, NEW."userId", NEW."refreshTokenHash", NEW."tokenFamilyId", NEW."expiresAt") IS DISTINCT FROM (OLD.id, OLD."userId", OLD."refreshTokenHash", OLD."tokenFamilyId", OLD."expiresAt")
 OR (OLD."rotatedAt" IS NOT NULL AND NEW."rotatedAt" IS DISTINCT FROM OLD."rotatedAt")
 OR (OLD."revokedAt" IS NOT NULL AND NEW."revokedAt" IS DISTINCT FROM OLD."revokedAt") THEN
  RAISE EXCEPTION 'customer session rotation/revocation evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER customer_session_guard BEFORE UPDATE ON "Session" FOR EACH ROW EXECUTE FUNCTION guard_customer_session();
COMMIT;
