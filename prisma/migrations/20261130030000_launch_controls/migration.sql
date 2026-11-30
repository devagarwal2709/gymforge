ALTER TABLE users ADD COLUMN "privacyConsentAt" TIMESTAMP(3);
CREATE TABLE auth_throttles (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires TIMESTAMPTZ NOT NULL);
CREATE INDEX auth_throttles_expiry ON auth_throttles(expires);
