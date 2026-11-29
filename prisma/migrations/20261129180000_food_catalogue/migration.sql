CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE foods (
  id SERIAL PRIMARY KEY, source TEXT NOT NULL, source_id TEXT NOT NULL,
  name TEXT NOT NULL, brand TEXT, category TEXT,
  UNIQUE (source, source_id)
);
CREATE INDEX foods_name_trgm ON foods USING gin (name gin_trgm_ops);
CREATE TABLE nutrients (code TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL);
CREATE TABLE food_nutrients (
  food_id INTEGER NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES nutrients(code), amount_per_100g DOUBLE PRECISION NOT NULL CHECK (amount_per_100g >= 0),
  source TEXT NOT NULL, PRIMARY KEY(food_id, code)
);
CREATE TABLE food_portions (
  food_id INTEGER NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  label TEXT NOT NULL, grams DOUBLE PRECISION NOT NULL CHECK (grams > 0), PRIMARY KEY(food_id, label)
);
