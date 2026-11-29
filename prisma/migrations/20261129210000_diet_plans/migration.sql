CREATE TABLE meal_plans (
  id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week TEXT NOT NULL, signature TEXT NOT NULL, UNIQUE(user_id, week)
);
CREATE TABLE meal_plan_items (
  plan_id INTEGER NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 0 AND 6),
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 7),
  meal JSONB NOT NULL, PRIMARY KEY(plan_id, day, slot)
);
