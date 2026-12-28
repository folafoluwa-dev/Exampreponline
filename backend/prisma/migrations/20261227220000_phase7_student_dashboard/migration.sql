-- Student study plans gain an explicit examination goal and named tasks.
ALTER TABLE "StudyPlan"
  ADD COLUMN "examinationTypeId" UUID,
  ADD COLUMN "targetScore" DECIMAL(5,2);

ALTER TABLE "StudyPlanItem" ADD COLUMN "title" TEXT;

ALTER TABLE "StudyPlan"
  ADD CONSTRAINT "StudyPlan_examinationTypeId_fkey"
  FOREIGN KEY ("examinationTypeId") REFERENCES "ExaminationType"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "StudyPlanItem_studyPlanId_status_scheduledDate_idx"
  ON "StudyPlanItem"("studyPlanId", "status", "scheduledDate");

CREATE UNIQUE INDEX "StudyPlanItem_studyPlanId_title_scheduledDate_key"
  ON "StudyPlanItem"("studyPlanId", "title", "scheduledDate");
