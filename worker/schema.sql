CREATE TABLE IF NOT EXISTS players (
  telegram_id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL DEFAULT '',
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  taps INTEGER NOT NULL DEFAULT 0 CHECK (taps >= 0),
  power INTEGER NOT NULL DEFAULT 1 CHECK (power >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_claims (
  telegram_id TEXT NOT NULL,
  claim_date TEXT NOT NULL,
  reward INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (telegram_id, claim_date),
  FOREIGN KEY (telegram_id) REFERENCES players(telegram_id)
);