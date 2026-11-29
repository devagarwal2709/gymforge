ALTER TABLE profiles ADD COLUMN adaptive_maintenance INTEGER;
CREATE TABLE body_metrics (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL,
  weight_kg DOUBLE PRECISION CHECK(weight_kg BETWEEN 1 AND 600),
  waist_cm DOUBLE PRECISION CHECK(waist_cm BETWEEN 1 AND 400),
  body_fat_pct DOUBLE PRECISION CHECK(body_fat_pct BETWEEN 1 AND 80),
  intake_complete BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY(user_id,date)
);
