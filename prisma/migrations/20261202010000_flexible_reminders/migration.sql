ALTER TABLE "reminder_settings"
  ADD COLUMN "minutes_by_day" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "paused_until" TEXT;

ALTER TABLE "notifications"
  ADD COLUMN "snoozed_until" TIMESTAMP(3);

ALTER TABLE "meal_log_items"
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
