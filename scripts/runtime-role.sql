-- Run as the database owner after migrations. Create a separate login and grant it gymforge_runtime.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='gymforge_runtime') THEN CREATE ROLE gymforge_runtime NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO gymforge_runtime;
GRANT SELECT ON exercises, exercise_alternatives, foods, nutrients, food_nutrients, food_portions, kb_chunks TO gymforge_runtime;
-- Online USDA search caches newly discovered foods without modifying existing catalogue rows.
GRANT INSERT ON foods, nutrients, food_nutrients, food_portions TO gymforge_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  users, refresh_tokens, password_resets, profiles, nutrition_targets, workout_sessions,
  workout_plans, plan_days, plan_day_exercises, session_sets, user_favourites,
  ai_conversations, ai_messages, ai_budgets, meal_logs, meal_log_items, meal_presets,
  meal_plans, meal_plan_items, body_metrics, events, reminder_settings, notifications, auth_throttles TO gymforge_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON custom_workout_entries TO gymforge_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO gymforge_runtime;
