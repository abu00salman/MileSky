-- MileSky initial schema (Cloudflare D1 / SQLite).
-- PDPL data minimisation: no IP addresses, no airline account passwords, no payment data.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name TEXT,
  locale TEXT NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar', 'en')),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  home_airport TEXT,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,               -- SHA-256 of the session token (the token itself is only in the cookie)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS saved_searches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  query_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_searches(user_id);

CREATE TABLE IF NOT EXISTS radar_watches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  query_json TEXT NOT NULL,
  channels_json TEXT NOT NULL DEFAULT '["email"]',
  active INTEGER NOT NULL DEFAULT 1,
  frequency_minutes INTEGER NOT NULL DEFAULT 360,
  last_checked_at TEXT,
  next_check_at TEXT NOT NULL,
  last_min_miles INTEGER,
  last_error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_radar_due ON radar_watches(active, next_check_at);
CREATE INDEX IF NOT EXISTS idx_radar_user ON radar_watches(user_id);

CREATE TABLE IF NOT EXISTS radar_alerts (
  id TEXT PRIMARY KEY,
  watch_id TEXT NOT NULL REFERENCES radar_watches(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('new', 'price_drop')),
  miles INTEGER,
  offer_json TEXT NOT NULL,
  channels_sent_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE (watch_id, fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON radar_alerts(user_id, created_at);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS wallet_balances (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id TEXT NOT NULL,
  balance INTEGER NOT NULL CHECK (balance >= 0),
  expires_on TEXT,
  note TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, program_id)
);

CREATE TABLE IF NOT EXISTS oauth_connections (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  access_token_enc TEXT NOT NULL,     -- AES-GCM encrypted with a key derived from SESSION_SECRET
  refresh_token_enc TEXT,
  expires_at TEXT,
  scope TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, provider)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS airport_overrides (
  code TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  name_ar TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS airline_overrides (
  code TEXT PRIMARY KEY,
  name_ar TEXT,
  name_en TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_usage (
  day TEXT NOT NULL,
  provider TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, provider)
);

CREATE TABLE IF NOT EXISTS search_log (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  user_id TEXT,
  origins TEXT NOT NULL,
  destination TEXT NOT NULL,
  cabins TEXT NOT NULL,
  result_count INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  error TEXT,
  providers_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_search_log_created ON search_log(created_at);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);

-- Bank points → airline miles transfer partners. Rows are shown to users ONLY when status = 'verified'
-- and a source_url to the bank's official terms is recorded.
CREATE TABLE IF NOT EXISTS transfer_partners (
  id TEXT PRIMARY KEY,
  bank_program TEXT NOT NULL,
  airline_program TEXT NOT NULL,
  ratio_from INTEGER,
  ratio_to INTEGER,
  min_transfer INTEGER,
  source_url TEXT,
  verified_at TEXT,
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'verified', 'retired')),
  updated_at TEXT NOT NULL,
  UNIQUE (bank_program, airline_program)
);
