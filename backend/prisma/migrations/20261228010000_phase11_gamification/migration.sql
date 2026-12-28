-- Phase 11: privacy opt-out for leaderboards and DB-enforced idempotency for point awards.
ALTER TABLE "StudentProfile" ADD COLUMN "leaderboardOptOut" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "PointTransaction_referenceType_referenceId_key"
  ON "PointTransaction"("referenceType", "referenceId");
