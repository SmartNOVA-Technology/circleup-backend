-- CU-BE-014A.1: non-executing self-only review intake. No existing rows or guards change.
CREATE TABLE "PrivacyReviewRequest" (
  id UUID NOT NULL,
  "subjectUserId" UUID NOT NULL,
  "clientRequestId" UUID NOT NULL,
  kind VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'RECEIVED',
  version INTEGER NOT NULL DEFAULT 1,
  "intentDigest" VARCHAR(64) NOT NULL,
  "contractVersion" VARCHAR(32) NOT NULL DEFAULT 'CU-BE-014A.1/1',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT date_trunc('milliseconds', CURRENT_TIMESTAMP),
  "creationAuditId" UUID NOT NULL,
  CONSTRAINT "PrivacyReviewRequest_pkey" PRIMARY KEY (id),
  CONSTRAINT privacy_review_kind CHECK (kind IN ('CLOSURE_REVIEW','DEACTIVATION_REVIEW','EXPORT_REVIEW')),
  CONSTRAINT privacy_review_status CHECK (status = 'RECEIVED'),
  CONSTRAINT privacy_review_version CHECK (version = 1),
  CONSTRAINT privacy_review_digest CHECK ("intentDigest" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT privacy_review_contract CHECK ("contractVersion" = 'CU-BE-014A.1/1'),
  CONSTRAINT "PrivacyReviewRequest_subjectUserId_fkey" FOREIGN KEY ("subjectUserId") REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "PrivacyReviewRequest_creationAuditId_fkey" FOREIGN KEY ("creationAuditId") REFERENCES "AuditEvent"(id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "PrivacyReviewRequest_creationAuditId_key" ON "PrivacyReviewRequest"("creationAuditId");
CREATE UNIQUE INDEX "PrivacyReviewRequest_subjectUserId_clientRequestId_key" ON "PrivacyReviewRequest"("subjectUserId","clientRequestId");
CREATE INDEX "PrivacyReviewRequest_subjectUserId_id_idx" ON "PrivacyReviewRequest"("subjectUserId",id);

CREATE FUNCTION privacy_review_insert_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.status <> 'RECEIVED' OR NEW.version <> 1 OR NEW."contractVersion" <> 'CU-BE-014A.1/1'
     OR NEW."createdAt" IS DISTINCT FROM date_trunc('milliseconds', CURRENT_TIMESTAMP) THEN
    RAISE EXCEPTION 'invalid privacy review intake state' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER privacy_review_insert BEFORE INSERT ON "PrivacyReviewRequest" FOR EACH ROW EXECUTE FUNCTION privacy_review_insert_guard();

CREATE FUNCTION privacy_review_immutable_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'privacy review receipt is immutable' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER privacy_review_immutable BEFORE UPDATE OR DELETE ON "PrivacyReviewRequest" FOR EACH ROW EXECUTE FUNCTION privacy_review_immutable_guard();

CREATE FUNCTION privacy_review_creation_audit_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public."AuditEvent" a WHERE a.id = NEW."creationAuditId"
      AND a."actorUserId" = NEW."subjectUserId" AND a."workspaceId" IS NULL
      AND a."entityType" = 'PrivacyReviewRequest' AND a."entityId" = NEW.id
      AND a.action = 'PRIVACY_REVIEW_RECEIVED'
      AND a."fromStatus" IS NULL AND a."toStatus" = 'RECEIVED'
      AND a.metadata = '{"contractVersion":"CU-BE-014A.1/1","version":1}'::jsonb
  ) THEN
    RAISE EXCEPTION 'invalid privacy review creation audit' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER privacy_review_creation_audit
AFTER INSERT ON "PrivacyReviewRequest" DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION privacy_review_creation_audit_guard();
