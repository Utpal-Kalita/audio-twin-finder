-- Audio Twin Finder: initial schema (see prd.md §7)

CREATE TABLE entries (
  id              TEXT PRIMARY KEY,
  access_hash     TEXT NOT NULL UNIQUE,      -- SHA-256 of the secret access token
  email_hash      TEXT,                      -- peppered SHA-256 of lowercased email (optional)
  email_enc       TEXT,                      -- AES-GCM encrypted email (optional)
  status          TEXT NOT NULL CHECK (status IN ('pending_verify','active','paused','matched')),

  t_city          TEXT NOT NULL,             -- normalized city (twin card)
  t_country       TEXT NOT NULL,             -- ISO 3166-1 alpha-2
  t_age           INTEGER NOT NULL,
  t_sign          TEXT NOT NULL,
  t_listen_time   TEXT NOT NULL,
  t_join_year     INTEGER NOT NULL,
  t_join_month    INTEGER,
  t_gift_song     TEXT NOT NULL,
  t_gift_artist   TEXT NOT NULL,

  s_city          TEXT NOT NULL,             -- self
  s_country       TEXT NOT NULL,
  s_age           INTEGER NOT NULL,
  s_sign          TEXT NOT NULL,
  s_listen_time   TEXT NOT NULL,
  s_join_year     INTEGER NOT NULL,
  s_join_month    INTEGER,

  edits_day       TEXT,
  edits_count     INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  expires_at      TEXT NOT NULL
);

CREATE INDEX idx_entries_self ON entries (s_city, s_sign, status);
CREATE INDEX idx_entries_twin ON entries (t_city, t_sign, status);
CREATE UNIQUE INDEX idx_entries_email ON entries (email_hash) WHERE email_hash IS NOT NULL;

CREATE TABLE matches (
  id            TEXT PRIMARY KEY,           -- sha256(sorted ids)
  entry_a       TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  entry_b       TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  score_ab      REAL NOT NULL,
  score_ba      REAL NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('candidate','confirmed','rejected','blocked','reported')),
  a_gift_ok     INTEGER,
  b_gift_ok     INTEGER,
  a_handle_enc  TEXT,
  b_handle_enc  TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX idx_matches_a ON matches (entry_a);
CREATE INDEX idx_matches_b ON matches (entry_b);

-- Pairs that were rejected/blocked are remembered by hash only, so they are never re-suggested
-- even after the match row is gone. Contains no personal data.
CREATE TABLE closed_pairs (
  pair_hash   TEXT PRIMARY KEY,
  created_at  TEXT NOT NULL
);

CREATE TABLE magic_tokens (
  token_hash  TEXT PRIMARY KEY,
  entry_id    TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);

CREATE TABLE reports (
  id          TEXT PRIMARY KEY,
  match_id    TEXT NOT NULL,
  reason      TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL
);

-- Aggregate counters only (landing page stats). No personal data.
CREATE TABLE stats (
  key    TEXT PRIMARY KEY,
  value  INTEGER NOT NULL DEFAULT 0
);
INSERT INTO stats (key, value) VALUES ('posts', 0), ('matches', 0);
