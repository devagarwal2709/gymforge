-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "activity" TEXT,
ADD COLUMN     "age" INTEGER,
ADD COLUMN     "allergies" TEXT,
ADD COLUMN     "bodyFatPercent" DOUBLE PRECISION,
ADD COLUMN     "cuisine" TEXT,
ADD COLUMN     "dietType" TEXT,
ADD COLUMN     "heightCm" DOUBLE PRECISION,
ADD COLUMN     "mealsPerDay" INTEGER,
ADD COLUMN     "nutritionSafety" TEXT,
ADD COLUMN     "planStartDate" VARCHAR(10),
ADD COLUMN     "sessionMinutes" INTEGER,
ADD COLUMN     "sex" TEXT;

-- CreateTable
CREATE TABLE "nutrition_targets" (
    "profileId" TEXT NOT NULL,
    "calories" INTEGER NOT NULL,
    "protein" INTEGER NOT NULL,
    "fat" INTEGER NOT NULL,
    "carbs" INTEGER NOT NULL,
    "bmr" INTEGER NOT NULL,
    "tdee" INTEGER NOT NULL,
    "activityFactor" DOUBLE PRECISION NOT NULL,
    "formula" TEXT NOT NULL,
    "floorApplied" BOOLEAN NOT NULL,

    CONSTRAINT "nutrition_targets_pkey" PRIMARY KEY ("profileId")
);

-- AddForeignKey
ALTER TABLE "nutrition_targets" ADD CONSTRAINT "nutrition_targets_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

