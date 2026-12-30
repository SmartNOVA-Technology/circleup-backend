BEGIN;
-- CreateEnum
CREATE TYPE "ManagementAuthPurpose" AS ENUM ('SETUP', 'LOGIN', 'VERIFY_EMAIL');

-- AlterTable
ALTER TABLE "ManagementSession" ADD COLUMN     "rotatedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ManagementMfaFactor" ADD COLUMN     "enrollmentExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "lastAcceptedStep" INTEGER NOT NULL DEFAULT -1;

-- CreateTable
CREATE TABLE "ManagementAuthToken" (
    "id" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "purpose" "ManagementAuthPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementAuthToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementRecoveryCode" (
    "id" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementRecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ManagementAuthToken_tokenHash_key" ON "ManagementAuthToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ManagementAuthToken_staffId_purpose_expiresAt_idx" ON "ManagementAuthToken"("staffId", "purpose", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ManagementRecoveryCode_codeHash_key" ON "ManagementRecoveryCode"("codeHash");

-- CreateIndex
CREATE INDEX "ManagementRecoveryCode_staffId_usedAt_idx" ON "ManagementRecoveryCode"("staffId", "usedAt");

-- AddForeignKey
ALTER TABLE "ManagementAuthToken" ADD CONSTRAINT "ManagementAuthToken_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementRecoveryCode" ADD CONSTRAINT "ManagementRecoveryCode_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Exactly one non-revoked TOTP enrollment (pending or verified) per staff identity.
CREATE UNIQUE INDEX management_one_live_totp ON "ManagementMfaFactor" ("staffId") WHERE type='TOTP' AND "revokedAt" IS NULL;
ALTER TABLE "ManagementMfaFactor" ADD CONSTRAINT management_totp_step CHECK ("lastAcceptedStep" >= -1);
CREATE FUNCTION guard_management_factor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."staffId",NEW.type) IS DISTINCT FROM (OLD.id,OLD."staffId",OLD.type) OR NEW."lastAcceptedStep" < OLD."lastAcceptedStep" OR (OLD."revokedAt" IS NOT NULL AND NEW."revokedAt" IS DISTINCT FROM OLD."revokedAt") OR (OLD."enabledAt" IS NOT NULL AND (NEW."encryptedSecret",NEW."staffId",NEW.type,NEW."enabledAt") IS DISTINCT FROM (OLD."encryptedSecret",OLD."staffId",OLD.type,OLD."enabledAt")) THEN
  RAISE EXCEPTION 'staff MFA evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER management_factor_guard BEFORE UPDATE ON "ManagementMfaFactor" FOR EACH ROW EXECUTE FUNCTION guard_management_factor();

CREATE FUNCTION guard_management_auth_token() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."staffId",NEW.purpose,NEW."tokenHash",NEW."expiresAt") IS DISTINCT FROM (OLD.id,OLD."staffId",OLD.purpose,OLD."tokenHash",OLD."expiresAt") OR (OLD."consumedAt" IS NOT NULL AND NEW."consumedAt" IS DISTINCT FROM OLD."consumedAt") OR (OLD."revokedAt" IS NOT NULL AND NEW."revokedAt" IS DISTINCT FROM OLD."revokedAt") THEN
  RAISE EXCEPTION 'staff challenge evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER management_auth_token_guard BEFORE UPDATE ON "ManagementAuthToken" FOR EACH ROW EXECUTE FUNCTION guard_management_auth_token();
CREATE FUNCTION guard_management_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."staffId",NEW."refreshTokenHash",NEW."tokenFamilyId",NEW."expiresAt",NEW."mfaVerifiedAt") IS DISTINCT FROM (OLD.id,OLD."staffId",OLD."refreshTokenHash",OLD."tokenFamilyId",OLD."expiresAt",OLD."mfaVerifiedAt") OR (OLD."rotatedAt" IS NOT NULL AND NEW."rotatedAt" IS DISTINCT FROM OLD."rotatedAt") OR (OLD."revokedAt" IS NOT NULL AND NEW."revokedAt" IS DISTINCT FROM OLD."revokedAt") THEN
  RAISE EXCEPTION 'staff session evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER management_session_guard BEFORE UPDATE ON "ManagementSession" FOR EACH ROW EXECUTE FUNCTION guard_management_session();
CREATE FUNCTION guard_management_recovery() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."staffId",NEW."codeHash") IS DISTINCT FROM (OLD.id,OLD."staffId",OLD."codeHash") OR (OLD."usedAt" IS NOT NULL AND NEW."usedAt" IS DISTINCT FROM OLD."usedAt") OR (OLD."revokedAt" IS NOT NULL AND NEW."revokedAt" IS DISTINCT FROM OLD."revokedAt") THEN
  RAISE EXCEPTION 'staff recovery evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER management_recovery_guard BEFORE UPDATE ON "ManagementRecoveryCode" FOR EACH ROW EXECUTE FUNCTION guard_management_recovery();

CREATE FUNCTION revoke_management_credentials() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE staff_scope uuid;
BEGIN
 IF TG_TABLE_NAME='ManagementStaff' THEN
  IF NEW.status NOT IN ('SUSPENDED','DISABLED','PENDING_SETUP') AND NOT NEW."mustChangePassword" AND NEW.role=OLD.role AND NEW."disabledAt" IS NOT DISTINCT FROM OLD."disabledAt" THEN RETURN NEW; END IF;
  staff_scope:=NEW.id;
 ELSE
  IF NEW."passwordHash"=OLD."passwordHash" THEN RETURN NEW; END IF;
  staff_scope:=NEW."staffId";
 END IF;
 UPDATE "ManagementSession" SET "revokedAt"=clock_timestamp() WHERE "staffId"=staff_scope AND "revokedAt" IS NULL;
 UPDATE "ManagementAuthToken" SET "revokedAt"=clock_timestamp() WHERE "staffId"=staff_scope AND "consumedAt" IS NULL AND "revokedAt" IS NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER management_status_revocation AFTER UPDATE OF status,role,"mustChangePassword","disabledAt" ON "ManagementStaff" FOR EACH ROW EXECUTE FUNCTION revoke_management_credentials();
CREATE TRIGGER management_password_revocation AFTER UPDATE OF "passwordHash" ON "ManagementCredential" FOR EACH ROW EXECUTE FUNCTION revoke_management_credentials();

CREATE FUNCTION revoke_management_factor_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."enabledAt" IS NOT NULL AND OLD."revokedAt" IS NULL AND NEW."revokedAt" IS NOT NULL THEN
  UPDATE "ManagementStaff" SET status='PENDING_SETUP',"mfaEnrolledAt"=NULL,"mustChangePassword"=true WHERE id=NEW."staffId";
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER management_factor_revocation AFTER UPDATE OF "revokedAt" ON "ManagementMfaFactor" FOR EACH ROW EXECUTE FUNCTION revoke_management_factor_sessions();

COMMIT;
