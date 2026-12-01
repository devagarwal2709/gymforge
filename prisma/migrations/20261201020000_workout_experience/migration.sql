ALTER TABLE "profiles"
  ADD COLUMN "trainingWeekdays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN "exerciseSwaps" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "workout_sessions"
  ADD COLUMN "endedEarlyAt" TIMESTAMP(3);
