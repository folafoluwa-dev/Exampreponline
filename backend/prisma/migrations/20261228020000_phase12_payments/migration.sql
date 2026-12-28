-- Phase 12: premium payments, subscriptions, refunds and teacher earnings.
ALTER TYPE "BillingInterval" ADD VALUE IF NOT EXISTS 'ANNUAL';
ALTER TYPE "SubscriptionStatus" ADD VALUE IF NOT EXISTS 'FAILED';

CREATE TYPE "PaymentRefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESSFUL', 'FAILED', 'CANCELLED');
CREATE TYPE "TeacherEarningStatus" AS ENUM ('PENDING', 'AVAILABLE', 'PAID', 'HELD', 'CANCELLED');

ALTER TABLE "MediaAsset" ADD COLUMN "isExclusive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PastQuestionPaper" ADD COLUMN "isPremium" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CbtExam" ADD COLUMN "isPremium" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "PaymentRefund" (
  "id" UUID NOT NULL,
  "paymentId" UUID NOT NULL,
  "requestedById" UUID,
  "provider" "PaymentProvider" NOT NULL,
  "providerRefundReference" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL,
  "status" "PaymentRefundStatus" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT,
  "idempotencyKey" TEXT,
  "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMPTZ(3),
  "verifiedAt" TIMESTAMPTZ(3),
  "failureReason" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PaymentRefund_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeacherEarning" (
  "id" UUID NOT NULL,
  "paymentId" UUID NOT NULL,
  "teacherProfileId" UUID NOT NULL,
  "lessonBookingId" UUID,
  "grossAmount" DECIMAL(12,2) NOT NULL,
  "platformCommissionAmount" DECIMAL(12,2) NOT NULL,
  "netAmount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL,
  "commissionRate" DECIMAL(5,4) NOT NULL,
  "status" "TeacherEarningStatus" NOT NULL DEFAULT 'PENDING',
  "payoutReference" TEXT,
  "availableAt" TIMESTAMPTZ(3),
  "paidAt" TIMESTAMPTZ(3),
  "metadata" JSONB,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "TeacherEarning_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentRefund_idempotencyKey_key" ON "PaymentRefund"("idempotencyKey");
CREATE INDEX "PaymentRefund_paymentId_status_idx" ON "PaymentRefund"("paymentId", "status");
CREATE INDEX "PaymentRefund_status_createdAt_idx" ON "PaymentRefund"("status", "createdAt");
CREATE INDEX "PaymentRefund_providerRefundReference_idx" ON "PaymentRefund"("providerRefundReference");
CREATE UNIQUE INDEX "TeacherEarning_paymentId_key" ON "TeacherEarning"("paymentId");
CREATE INDEX "TeacherEarning_teacherProfileId_status_idx" ON "TeacherEarning"("teacherProfileId", "status");
CREATE INDEX "TeacherEarning_status_createdAt_idx" ON "TeacherEarning"("status", "createdAt");
CREATE INDEX "TeacherEarning_lessonBookingId_idx" ON "TeacherEarning"("lessonBookingId");

ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TeacherEarning" ADD CONSTRAINT "TeacherEarning_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherEarning" ADD CONSTRAINT "TeacherEarning_teacherProfileId_fkey" FOREIGN KEY ("teacherProfileId") REFERENCES "TeacherProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
