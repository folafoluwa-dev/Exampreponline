ALTER TYPE "TeacherVerificationStatus" ADD VALUE 'UNDER_REVIEW';

ALTER TABLE "TeacherProfile"
  ADD COLUMN "profilePhotoMediaId" UUID,
  ADD COLUMN "qualifications" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "qualificationSummary" TEXT,
  ADD COLUMN "teachingLanguages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "publicEmail" TEXT,
  ADD COLUMN "publicPhone" TEXT,
  ADD COLUMN "identityLegalName" TEXT,
  ADD COLUMN "identityDocumentType" TEXT,
  ADD COLUMN "identityCountry" TEXT,
  ADD COLUMN "reviewNotes" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMPTZ(3),
  ADD COLUMN "informationRequestedAt" TIMESTAMPTZ(3);

ALTER TABLE "TeacherProfile"
  ADD CONSTRAINT "TeacherProfile_profilePhotoMediaId_fkey"
  FOREIGN KEY ("profilePhotoMediaId") REFERENCES "MediaAsset"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TeacherExaminationType" (
  "id" UUID NOT NULL,
  "teacherProfileId" UUID NOT NULL,
  "examinationTypeId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TeacherExaminationType_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TeacherExaminationType_teacherProfileId_examinationTypeId_key"
  ON "TeacherExaminationType"("teacherProfileId", "examinationTypeId");
CREATE INDEX "TeacherExaminationType_examinationTypeId_idx"
  ON "TeacherExaminationType"("examinationTypeId");

ALTER TABLE "TeacherExaminationType"
  ADD CONSTRAINT "TeacherExaminationType_teacherProfileId_fkey"
  FOREIGN KEY ("teacherProfileId") REFERENCES "TeacherProfile"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "TeacherExaminationType_examinationTypeId_fkey"
  FOREIGN KEY ("examinationTypeId") REFERENCES "ExaminationType"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
