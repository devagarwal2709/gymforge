BEGIN;

-- AlterTable
ALTER TABLE "workout_sessions" ADD COLUMN     "prescription" JSONB;

-- CreateTable
CREATE TABLE "workout_plans" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "profileKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "equipment" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "reasons" TEXT[],

    CONSTRAINT "workout_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_days" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "plan_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_day_exercises" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "exerciseSlug" TEXT NOT NULL,
    "prescription" JSONB NOT NULL,

    CONSTRAINT "plan_day_exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exercise_alternatives" (
    "exerciseId" INTEGER NOT NULL,
    "alternativeId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "exercise_alternatives_pkey" PRIMARY KEY ("exerciseId","alternativeId")
);

-- CreateIndex
CREATE UNIQUE INDEX "workout_plans_userId_key" ON "workout_plans"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "plan_days_planId_weekday_key" ON "plan_days"("planId", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "plan_day_exercises_dayId_position_key" ON "plan_day_exercises"("dayId", "position");

-- CreateIndex
CREATE INDEX "exercise_alternatives_alternativeId_idx" ON "exercise_alternatives"("alternativeId");

-- AddForeignKey
ALTER TABLE "workout_plans" ADD CONSTRAINT "workout_plans_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_days" ADD CONSTRAINT "plan_days_planId_fkey" FOREIGN KEY ("planId") REFERENCES "workout_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_day_exercises" ADD CONSTRAINT "plan_day_exercises_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "plan_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_alternatives" ADD CONSTRAINT "exercise_alternatives_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "exercises"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_alternatives" ADD CONSTRAINT "exercise_alternatives_alternativeId_fkey" FOREIGN KEY ("alternativeId") REFERENCES "exercises"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill alternatives on installations that already have the exercise library.
WITH curated(slug, movement, muscles, beginner) AS (VALUES
  ('Bodyweight_Squat', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Sit_Squats', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Dumbbell_Squat', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Dumbbell_Lunges', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Barbell_Squat', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Leg_Press', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Goblet_Squat', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Bodyweight_Walking_Lunge', 'squat', ARRAY['quadriceps']::text[], TRUE),
  ('Dumbbell_Rear_Lunge', 'squat', ARRAY['quadriceps']::text[], FALSE),
  ('Butt_Lift_Bridge', 'hinge', ARRAY['glutes']::text[], TRUE),
  ('Pelvic_Tilt_Into_Bridge', 'hinge', ARRAY['lower back']::text[], FALSE),
  ('Single_Leg_Glute_Bridge', 'hinge', ARRAY['glutes']::text[], TRUE),
  ('Glute_Kickback', 'hinge', ARRAY['glutes']::text[], TRUE),
  ('Stiff-Legged_Dumbbell_Deadlift', 'hinge', ARRAY['hamstrings']::text[], TRUE),
  ('Romanian_Deadlift', 'hinge', ARRAY['hamstrings']::text[], FALSE),
  ('Barbell_Deadlift', 'hinge', ARRAY['lower back']::text[], FALSE),
  ('Barbell_Glute_Bridge', 'hinge', ARRAY['glutes']::text[], FALSE),
  ('Barbell_Hip_Thrust', 'hinge', ARRAY['glutes']::text[], FALSE),
  ('Incline_Push-Up', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Pushups', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Incline_Push-Up_Medium', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Incline_Push-Up_Wide', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Decline_Push-Up', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Dumbbell_Floor_Press', 'horizontalPush', ARRAY['triceps']::text[], FALSE),
  ('Dumbbell_Bench_Press', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Barbell_Bench_Press_-_Medium_Grip', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Machine_Bench_Press', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Cable_Chest_Press', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('One-Arm_Dumbbell_Row', 'horizontalPull', ARRAY['middle back']::text[], TRUE),
  ('Bent_Over_Two-Dumbbell_Row', 'horizontalPull', ARRAY['middle back']::text[], TRUE),
  ('Bent_Over_Two-Dumbbell_Row_With_Palms_In', 'horizontalPull', ARRAY['middle back']::text[], TRUE),
  ('Bent_Over_Barbell_Row', 'horizontalPull', ARRAY['middle back']::text[], TRUE),
  ('Seated_Cable_Rows', 'horizontalPull', ARRAY['middle back']::text[], TRUE),
  ('Leverage_Iso_Row', 'horizontalPull', ARRAY['lats']::text[], TRUE),
  ('Reverse_Flyes', 'accessory', ARRAY['shoulders']::text[], TRUE),
  ('Reverse_Machine_Flyes', 'accessory', ARRAY['shoulders']::text[], TRUE),
  ('Dumbbell_Shoulder_Press', 'verticalPush', ARRAY['shoulders']::text[], FALSE),
  ('Dumbbell_One-Arm_Shoulder_Press', 'verticalPush', ARRAY['shoulders']::text[], FALSE),
  ('Standing_Military_Press', 'verticalPush', ARRAY['shoulders']::text[], TRUE),
  ('Barbell_Shoulder_Press', 'verticalPush', ARRAY['shoulders']::text[], FALSE),
  ('Leverage_Shoulder_Press', 'verticalPush', ARRAY['shoulders']::text[], TRUE),
  ('Cable_Shoulder_Press', 'verticalPush', ARRAY['shoulders']::text[], TRUE),
  ('Close-Grip_Front_Lat_Pulldown', 'verticalPull', ARRAY['lats']::text[], TRUE),
  ('Wide-Grip_Lat_Pulldown', 'verticalPull', ARRAY['lats']::text[], TRUE),
  ('V-Bar_Pulldown', 'verticalPull', ARRAY['lats']::text[], FALSE),
  ('One_Arm_Lat_Pulldown', 'verticalPull', ARRAY['lats']::text[], TRUE),
  ('Underhand_Cable_Pulldowns', 'verticalPull', ARRAY['lats']::text[], TRUE),
  ('Pullups', 'verticalPull', ARRAY['lats']::text[], FALSE),
  ('Chin-Up', 'verticalPull', ARRAY['lats']::text[], FALSE),
  ('Dead_Bug', 'core', ARRAY['abdominals']::text[], TRUE),
  ('Crunches', 'core', ARRAY['abdominals']::text[], TRUE),
  ('Reverse_Crunch', 'core', ARRAY['abdominals']::text[], TRUE),
  ('Tuck_Crunch', 'core', ARRAY['abdominals']::text[], TRUE),
  ('Oblique_Crunches_-_On_The_Floor', 'core', ARRAY['abdominals']::text[], TRUE),
  ('Ab_Crunch_Machine', 'core', ARRAY['abdominals']::text[], FALSE),
  ('Cable_Crunch', 'core', ARRAY['abdominals']::text[], TRUE),
  ('Standing_Dumbbell_Calf_Raise', 'accessory', ARRAY['calves']::text[], FALSE),
  ('Seated_Calf_Raise', 'accessory', ARRAY['calves']::text[], TRUE),
  ('Side_Lateral_Raise', 'accessory', ARRAY['shoulders']::text[], TRUE),
  ('Seated_Side_Lateral_Raise', 'accessory', ARRAY['shoulders']::text[], TRUE),
  ('Hammer_Curls', 'accessory', ARRAY['biceps']::text[], TRUE),
  ('Dumbbell_Bicep_Curl', 'accessory', ARRAY['biceps']::text[], TRUE),
  ('Barbell_Curl', 'accessory', ARRAY['biceps']::text[], TRUE),
  ('Tricep_Dumbbell_Kickback', 'accessory', ARRAY['triceps']::text[], TRUE),
  ('Push-Up_Wide', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Pushups_Close_and_Wide_Hand_Positions', 'horizontalPush', ARRAY['chest']::text[], TRUE),
  ('Dumbbell_Seated_One-Leg_Calf_Raise', 'accessory', ARRAY['calves']::text[], TRUE)
)
INSERT INTO "exercise_alternatives" ("exerciseId", "alternativeId", "reason")
SELECT original.id, alternative.id, 'Same movement pattern. Equipment: ' || alternative.equipment || '.'
FROM curated src
JOIN curated dst ON dst.movement = src.movement AND dst.beginner AND dst.slug <> src.slug
  AND (src.movement <> 'accessory' OR src.muscles && dst.muscles)
JOIN exercises original ON original.slug = src.slug
JOIN exercises alternative ON alternative.slug = dst.slug;

COMMIT;
