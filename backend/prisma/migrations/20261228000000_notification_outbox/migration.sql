ALTER TABLE "Notification" ADD COLUMN "eventKey" TEXT;
CREATE UNIQUE INDEX "Notification_userId_eventKey_key" ON "Notification"("userId", "eventKey");
ALTER TABLE "NotificationDelivery" ADD COLUMN "scheduledAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "providerMessageId" TEXT;
CREATE INDEX "NotificationDelivery_channel_status_scheduledAt_idx" ON "NotificationDelivery"("channel", "status", "scheduledAt");
