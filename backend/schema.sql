-- The server creates these tables automatically on start.
-- This file is here for your report, or to run by hand in the Neon SQL Editor.
CREATE TABLE IF NOT EXISTS friends (
  id         SERIAL PRIMARY KEY,
  key        TEXT UNIQUE NOT NULL,
  name       TEXT NOT NULL,
  pin_hash   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tasks (
  id         SERIAL PRIMARY KEY,
  text       TEXT NOT NULL,
  points     INTEGER NOT NULL DEFAULT 10,
  added_by   TEXT NOT NULL,
  day        TEXT NOT NULL,
  done       BOOLEAN NOT NULL DEFAULT false,
  done_by    TEXT,
  done_day   TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_day_idx ON tasks (day);
CREATE INDEX IF NOT EXISTS tasks_done_day_idx ON tasks (done_day);
