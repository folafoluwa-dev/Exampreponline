-- Phase 6 adds nullable provenance columns so existing scan rows remain valid.
ALTER TABLE "ScanSource"
  ADD COLUMN "examinationTypeId" UUID,
  ADD COLUMN "subjectId" UUID,
  ADD COLUMN "year" INTEGER,
  ADD COLUMN "sourceHash" TEXT,
  ADD COLUMN "pastQuestionPaperId" UUID;

ALTER TABLE "Question" ADD COLUMN "passageText" TEXT;
ALTER TABLE "ExtractionJob"
  ADD COLUMN "retryOfId" UUID,
  ADD COLUMN "attemptNumber" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ExtractedQuestion"
  ADD COLUMN "sourceOrdinal" INTEGER,
  ADD COLUMN "sourceQuestionNumber" TEXT,
  ADD COLUMN "passageText" TEXT;

CREATE UNIQUE INDEX "ScanSource_sourceHash_key" ON "ScanSource"("sourceHash");
CREATE UNIQUE INDEX "ScanSource_pastQuestionPaperId_key" ON "ScanSource"("pastQuestionPaperId");
CREATE INDEX "ScanSource_examinationTypeId_subjectId_year_idx" ON "ScanSource"("examinationTypeId", "subjectId", "year");
CREATE INDEX "ExtractionJob_retryOfId_idx" ON "ExtractionJob"("retryOfId");
CREATE UNIQUE INDEX "ExtractedQuestion_scanSourceId_scannedPageId_sourceOrdinal_key" ON "ExtractedQuestion"("scanSourceId", "scannedPageId", "sourceOrdinal");

CREATE TABLE "QuestionTopic" (
  "questionId" UUID NOT NULL,
  "topicId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuestionTopic_pkey" PRIMARY KEY ("questionId", "topicId")
);
CREATE INDEX "QuestionTopic_topicId_idx" ON "QuestionTopic"("topicId");

CREATE TABLE "ExtractedQuestionTopic" (
  "extractedQuestionId" UUID NOT NULL,
  "topicId" UUID NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExtractedQuestionTopic_pkey" PRIMARY KEY ("extractedQuestionId", "topicId")
);
CREATE INDEX "ExtractedQuestionTopic_topicId_idx" ON "ExtractedQuestionTopic"("topicId");

ALTER TABLE "ScanSource" ADD CONSTRAINT "ScanSource_examinationTypeId_fkey" FOREIGN KEY ("examinationTypeId") REFERENCES "ExaminationType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ScanSource" ADD CONSTRAINT "ScanSource_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ScanSource" ADD CONSTRAINT "ScanSource_pastQuestionPaperId_fkey" FOREIGN KEY ("pastQuestionPaperId") REFERENCES "PastQuestionPaper"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ExtractionJob" ADD CONSTRAINT "ExtractionJob_retryOfId_fkey" FOREIGN KEY ("retryOfId") REFERENCES "ExtractionJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "QuestionTopic" ADD CONSTRAINT "QuestionTopic_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QuestionTopic" ADD CONSTRAINT "QuestionTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExtractedQuestionTopic" ADD CONSTRAINT "ExtractedQuestionTopic_extractedQuestionId_fkey" FOREIGN KEY ("extractedQuestionId") REFERENCES "ExtractedQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExtractedQuestionTopic" ADD CONSTRAINT "ExtractedQuestionTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
