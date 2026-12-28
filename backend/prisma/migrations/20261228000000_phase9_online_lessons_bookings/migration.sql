CREATE TYPE "LessonFormat" AS ENUM ('ONE_TO_ONE', 'GROUP');

ALTER TYPE "BookingStatus" ADD VALUE 'PENDING_PAYMENT';
ALTER TYPE "BookingStatus" ADD VALUE 'REJECTED';
ALTER TYPE "BookingStatus" ADD VALUE 'REFUNDED';
ALTER TYPE "PaymentStatus" ADD VALUE 'NOT_REQUIRED';

ALTER TABLE "Lesson"
  ADD COLUMN "format" "LessonFormat" NOT NULL DEFAULT 'ONE_TO_ONE',
  ADD COLUMN "learningObjectives" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "minimumNoticeMinutes" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "cancellationDeadlineHours" INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN "reschedulingDeadlineHours" INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN "requiresTeacherApproval" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN "allowRescheduling" BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX "Lesson_status_format_price_idx" ON "Lesson"("status", "format", "price");

CREATE TABLE "LessonExaminationType" (
  "id" UUID NOT NULL,
  "lessonId" UUID NOT NULL,
  "examinationTypeId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LessonExaminationType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LessonExaminationType_lessonId_examinationTypeId_key"
  ON "LessonExaminationType"("lessonId", "examinationTypeId");
CREATE INDEX "LessonExaminationType_examinationTypeId_idx"
  ON "LessonExaminationType"("examinationTypeId");
ALTER TABLE "LessonExaminationType"
  ADD CONSTRAINT "LessonExaminationType_lessonId_fkey"
  FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "LessonExaminationType_examinationTypeId_fkey"
  FOREIGN KEY ("examinationTypeId") REFERENCES "ExaminationType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LessonTopic" (
  "id" UUID NOT NULL,
  "lessonId" UUID NOT NULL,
  "topicId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LessonTopic_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LessonTopic_lessonId_topicId_key" ON "LessonTopic"("lessonId", "topicId");
CREATE INDEX "LessonTopic_topicId_idx" ON "LessonTopic"("topicId");
ALTER TABLE "LessonTopic"
  ADD CONSTRAINT "LessonTopic_lessonId_fkey"
  FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "LessonTopic_topicId_fkey"
  FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LessonBooking"
  ADD COLUMN "rescheduledFromAt" TIMESTAMPTZ(3),
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "paymentExpiresAt" TIMESTAMPTZ(3),
  ADD COLUMN "meetingUrl" TEXT,
  ADD COLUMN "meetingPasscode" TEXT;
DROP INDEX "LessonBooking_lessonId_studentId_scheduledStartAt_key";
CREATE INDEX "LessonBooking_lessonId_studentId_scheduledStartAt_idx"
  ON "LessonBooking"("lessonId", "studentId", "scheduledStartAt");
CREATE UNIQUE INDEX "LessonBooking_idempotencyKey_key" ON "LessonBooking"("idempotencyKey");
CREATE INDEX "LessonBooking_lessonId_status_scheduledStartAt_idx"
  ON "LessonBooking"("lessonId", "status", "scheduledStartAt");
CREATE INDEX "LessonBooking_studentId_scheduledStartAt_idx"
  ON "LessonBooking"("studentId", "scheduledStartAt");

ALTER TABLE "LessonReview"
  ADD COLUMN "moderatedById" UUID,
  ADD COLUMN "moderatedAt" TIMESTAMPTZ(3),
  ADD COLUMN "moderationNotes" TEXT;
ALTER TABLE "LessonReview" ALTER COLUMN "isPublished" SET DEFAULT FALSE;
ALTER TABLE "LessonReview"
  ADD CONSTRAINT "LessonReview_moderatedById_fkey"
  FOREIGN KEY ("moderatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
