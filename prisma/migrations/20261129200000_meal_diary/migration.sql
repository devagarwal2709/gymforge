CREATE TABLE meal_logs (
  id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL, meal_type TEXT NOT NULL CHECK (meal_type IN ('Breakfast','Lunch','Dinner','Snack')),
  UNIQUE(user_id,date,meal_type)
);
CREATE TABLE meal_log_items (
  log_id INTEGER NOT NULL REFERENCES meal_logs(id) ON DELETE CASCADE,
  id TEXT NOT NULL, grams DOUBLE PRECISION NOT NULL CHECK (grams > 0), food JSONB NOT NULL,
  PRIMARY KEY(log_id,id)
);
CREATE TABLE meal_presets (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('food','meal')),
  name TEXT NOT NULL, items JSONB NOT NULL, PRIMARY KEY(user_id,id)
);
