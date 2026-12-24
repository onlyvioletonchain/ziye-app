CREATE TABLE IF NOT EXISTS reading_progress (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE INDEX IF NOT EXISTS reading_progress_user_rev
  ON reading_progress (user_id, rev);

CREATE TABLE IF NOT EXISTS sync_meta (
  user_id TEXT PRIMARY KEY,
  rev INTEGER NOT NULL
);
