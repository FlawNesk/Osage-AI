CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 40),
  category TEXT NOT NULL,
  text TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  reply TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS by_creation ON tickets(created);
CREATE TABLE IF NOT EXISTS discord_queue (
  id TEXT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_try INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS queue_by_time ON discord_queue(next_try);

CREATE TABLE IF NOT EXISTS discord_links (
  ticket TEXT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  channel TEXT NOT NULL, message TEXT UNIQUE NOT NULL, bot TEXT NOT NULL,
  answered TEXT, marked INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS discord_cursor (
  owner TEXT PRIMARY KEY, channel TEXT NOT NULL, bot TEXT NOT NULL, last_id TEXT NOT NULL
);

-- Additive migration for 0.1.7 databases. tickets.image still holds the sender data URI.
CREATE INDEX IF NOT EXISTS with_attachment ON tickets(created) WHERE image <> '';
CREATE TABLE IF NOT EXISTS reply_media (
  ticket TEXT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  mime TEXT NOT NULL CHECK (mime IN ('image/gif','image/png','image/jpeg','video/mp4')),
  data BLOB NOT NULL CHECK (typeof(data)='blob' AND length(data) BETWEEN 1 AND 1048576)
);
