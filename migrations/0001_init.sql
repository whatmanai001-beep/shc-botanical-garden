-- หลังบ้านสวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์
-- โครงสร้างฐานข้อมูลสำหรับ Cloudflare D1

CREATE TABLE IF NOT EXISTS plants (
  pk INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  local_names TEXT NOT NULL DEFAULT '',
  scientific_name TEXT NOT NULL DEFAULT '',
  family TEXT NOT NULL DEFAULT '',
  habit TEXT NOT NULL DEFAULT '',
  habit_group TEXT NOT NULL DEFAULT 'อื่น ๆ',
  traits TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  first_year INTEGER NOT NULL DEFAULT 2557,
  introduced INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_plants_family ON plants (family);
CREATE INDEX IF NOT EXISTS idx_plants_group ON plants (habit_group);
CREATE INDEX IF NOT EXISTS idx_plants_year ON plants (first_year);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor')),
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  attempted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_time ON login_attempts (attempted_at);

CREATE TABLE IF NOT EXISTS plant_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plant_pk INTEGER,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete')),
  plant_code TEXT NOT NULL,
  plant_name TEXT NOT NULL,
  user_id INTEGER,
  username TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_revisions_time ON plant_revisions (changed_at);
