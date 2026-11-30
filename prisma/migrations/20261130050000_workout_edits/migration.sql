DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='gymforge_runtime') THEN
    GRANT UPDATE, DELETE ON custom_workout_entries TO gymforge_runtime;
  END IF;
END $$;
