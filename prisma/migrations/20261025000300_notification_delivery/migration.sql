BEGIN;
ALTER TABLE "NotificationPreference" ADD COLUMN "inAppActivity" BOOLEAN NOT NULL DEFAULT true, ADD COLUMN "emailActivity" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Notification" ADD COLUMN "eventId" UUID, ADD COLUMN "inAppState" VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE', ADD COLUMN "emailState" VARCHAR(24) NOT NULL DEFAULT 'LEGACY', ADD COLUMN "retiredAt" TIMESTAMPTZ(3);
ALTER TABLE "OutboxEvent" ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'PENDING', ADD COLUMN "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "leaseToken" UUID, ADD COLUMN "leaseUntil" TIMESTAMPTZ(3), ADD COLUMN "lastErrorCode" VARCHAR(80), ADD COLUMN "dedupeKey" VARCHAR(160), ADD COLUMN channel VARCHAR(24), ADD COLUMN "notificationId" UUID, ADD COLUMN "replayCount" INTEGER NOT NULL DEFAULT 0;
UPDATE "OutboxEvent" SET status='COMPLETED' WHERE "processedAt" IS NOT NULL;
CREATE UNIQUE INDEX "Notification_eventId_userId_key" ON "Notification"("eventId","userId");
CREATE UNIQUE INDEX "OutboxEvent_dedupeKey_key" ON "OutboxEvent"("dedupeKey");
CREATE INDEX "OutboxEvent_status_availableAt_idx" ON "OutboxEvent"(status,"availableAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "OutboxEvent"(id) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"(id) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "OutboxEvent" ADD CONSTRAINT outbox_status CHECK (status IN ('PENDING','PROCESSING','RETRY','COMPLETED','DEAD')),
 ADD CONSTRAINT outbox_lease CHECK ((status='PROCESSING')=("leaseToken" IS NOT NULL AND "leaseUntil" IS NOT NULL)),
 ADD CONSTRAINT outbox_attempts CHECK (attempts>=0 AND "replayCount">=0),
 ADD CONSTRAINT outbox_channel CHECK ((channel IS NULL AND "notificationId" IS NULL) OR (channel='EMAIL' AND "notificationId" IS NOT NULL AND "dedupeKey" IS NOT NULL));
ALTER TABLE "Notification" ADD CONSTRAINT notification_inapp_state CHECK ("inAppState" IN ('AVAILABLE','SUPPRESSED')),
 ADD CONSTRAINT notification_email_state CHECK ("emailState" IN ('LEGACY','PENDING','ACCEPTED','SUPPRESSED','DISABLED','DEAD','RETIRED','INELIGIBLE'));
CREATE FUNCTION guard_notification_binding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW."userId",NEW."workspaceId",NEW.kind,NEW."eventId",NEW."safePayload",NEW."createdAt") IS DISTINCT FROM (OLD.id,OLD."userId",OLD."workspaceId",OLD.kind,OLD."eventId",OLD."safePayload",OLD."createdAt") THEN
  RAISE EXCEPTION 'notification binding and content are immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notification_binding_guard BEFORE UPDATE ON "Notification" FOR EACH ROW EXECUTE FUNCTION guard_notification_binding();
CREATE FUNCTION guard_outbox_binding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW.kind,NEW."safePayload",NEW."createdAt",NEW.channel,NEW."notificationId",NEW."dedupeKey") IS DISTINCT FROM (OLD.id,OLD.kind,OLD."safePayload",OLD."createdAt",OLD.channel,OLD."notificationId",OLD."dedupeKey") THEN
  RAISE EXCEPTION 'outbox payload and delivery identity are immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER outbox_binding_guard BEFORE UPDATE ON "OutboxEvent" FOR EACH ROW EXECUTE FUNCTION guard_outbox_binding();
COMMIT;
