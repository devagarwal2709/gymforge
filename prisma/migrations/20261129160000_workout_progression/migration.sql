BEGIN;

-- AlterTable
ALTER TABLE "workout_sessions" ADD COLUMN     "adjustmentVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "skippedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "session_sets" ADD COLUMN     "rpe" INTEGER;
ALTER TABLE "session_sets" ADD CONSTRAINT "session_sets_rpe_range" CHECK ("rpe" BETWEEN 1 AND 10);

COMMIT;
