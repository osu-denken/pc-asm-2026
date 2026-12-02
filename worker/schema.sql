CREATE TABLE IF NOT EXISTS records (
  id    TEXT PRIMARY KEY,
  time  REAL NOT NULL,
  name  TEXT NOT NULL DEFAULT '',
  parts TEXT NOT NULL DEFAULT '',
  at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS records_time ON records (time);
