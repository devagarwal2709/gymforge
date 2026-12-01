ALTER TABLE profiles ADD COLUMN "nutritionMode" TEXT NOT NULL DEFAULT 'estimate'
  CHECK ("nutritionMode" IN ('estimate','log','later'));
ALTER TABLE meal_plans ADD COLUMN "dayDiets" JSONB;
