CREATE TABLE events (
 id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 type TEXT NOT NULL, key TEXT NOT NULL, payload JSONB NOT NULL, occurred_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,type,key)
);
CREATE TABLE reminder_settings (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, zone TEXT NOT NULL,
 minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 1439), weekdays INTEGER[] NOT NULL
);
CREATE TABLE notifications (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL,
 minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 1439), dismissed BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY(user_id,date)
);
-- Record committed activity alongside the original write without copying health values or free text.
CREATE FUNCTION gf_log_activity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r jsonb; owner_id text; source_key text;
BEGIN
 IF TG_OP = 'DELETE' THEN r := to_jsonb(OLD); ELSE r := to_jsonb(NEW); END IF;
 IF TG_OP = 'UPDATE' AND to_jsonb(OLD) - 'updatedAt' = r - 'updatedAt' THEN RETURN NULL; END IF;
 owner_id := COALESCE(r->>'userId',r->>'user_id');
 IF TG_TABLE_NAME='session_sets' THEN SELECT "userId" INTO owner_id FROM workout_sessions WHERE id=r->>'sessionId';
 ELSIF TG_TABLE_NAME='meal_log_items' THEN SELECT user_id INTO owner_id FROM meal_logs WHERE id=(r->>'log_id')::integer;
 ELSIF TG_TABLE_NAME='meal_plan_items' THEN SELECT user_id INTO owner_id FROM meal_plans WHERE id=(r->>'plan_id')::integer;
 END IF;
 IF owner_id IS NULL OR NOT EXISTS(SELECT FROM users WHERE id=owner_id) THEN RETURN NULL; END IF;
 source_key := concat_ws('/',r->>'id',r->>'date',r->>'log_id',r->>'plan_id',r->>'day',r->>'slot',r->>'exerciseId');
 INSERT INTO events(user_id,type,key,payload) VALUES(owner_id,TG_TABLE_NAME||'.'||lower(TG_OP),
   source_key||'/'||gen_random_uuid(), '{}');
 RETURN NULL;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['profiles','workout_sessions','session_sets','meal_log_items','meal_presets','meal_plan_items','body_metrics','user_favourites'] LOOP
 EXECUTE format('CREATE TRIGGER gf_activity AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION gf_log_activity()',t);
 END LOOP;
END $$;
