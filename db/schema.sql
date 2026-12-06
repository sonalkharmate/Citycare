PRAGMA foreign_keys = ON;

-- Cities operated on the platform -------------------------------
CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  default_zoom INTEGER NOT NULL DEFAULT 12,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

-- Departments inside a city ------------------------------------
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  city_id TEXT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  contact_email TEXT,
  head_name TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_departments_city ON departments(city_id);

-- Platform users, all four roles --------------------------------
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('citizen','officer','admin','super_admin')),
  city_id TEXT REFERENCES cities(id),
  department_id TEXT REFERENCES departments(id),
  preferred_language TEXT NOT NULL DEFAULT 'en',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_city ON users(city_id);

-- Opaque session tokens (only the hash is stored) ----------------
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

-- Reports --------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  ticket_no TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low','medium','high','critical')),
  status TEXT NOT NULL CHECK (status IN ('submitted','under_review','assigned','in_progress','resolved','reopened')),
  priority_label TEXT NOT NULL DEFAULT 'medium',
  priority_score INTEGER NOT NULL DEFAULT 0,
  city_id TEXT NOT NULL REFERENCES cities(id),
  department_id TEXT REFERENCES departments(id),
  reporter_id TEXT NOT NULL REFERENCES users(id),
  address TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 1,
  is_suspicious INTEGER NOT NULL DEFAULT 0,
  suspicious_reason TEXT,
  merged_into_id TEXT REFERENCES reports(id),
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  reopened_count INTEGER NOT NULL DEFAULT 0,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_city ON reports(city_id);
CREATE INDEX IF NOT EXISTS idx_reports_bbox ON reports(lat, lng);

-- Precise location payload (GPS / map pin / manual) ---------------
CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  accuracy REAL,
  source TEXT NOT NULL CHECK (source IN ('gps','map','manual')),
  address TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_locations_report ON locations(report_id);

-- Media attached to reports ---------------------------------------
CREATE TABLE IF NOT EXISTS report_media (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('photo','video','voice')),
  storage_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  caption TEXT,
  uploader_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_report ON report_media(report_id);

-- Status timeline --------------------------------------------------
CREATE TABLE IF NOT EXISTS report_status_history (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  actor_id TEXT REFERENCES users(id),
  actor_role TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_report ON report_status_history(report_id);

-- Assignment history ----------------------------------------------
CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  department_id TEXT REFERENCES departments(id),
  officer_id TEXT REFERENCES users(id),
  assigned_by TEXT REFERENCES users(id),
  note TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_assignments_report ON assignments(report_id);
CREATE INDEX IF NOT EXISTS idx_assignments_officer ON assignments(officer_id, is_active);

-- Resolution evidence uploaded by authorities ----------------------
CREATE TABLE IF NOT EXISTS resolution_evidence (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'photo',
  note TEXT,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_evidence_report ON resolution_evidence(report_id);

-- AI analysis, always reviewable ------------------------------------
CREATE TABLE IF NOT EXISTS ai_analysis (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  priority_score INTEGER NOT NULL,
  priority_label TEXT NOT NULL,
  factors TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id),
  department_confidence REAL NOT NULL DEFAULT 0,
  summary TEXT,
  duplicate_candidates TEXT,
  transcript TEXT,
  analysis_note TEXT NOT NULL,
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending','approved','flagged')),
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_report ON ai_analysis(report_id);

CREATE TABLE IF NOT EXISTS duplicate_groups (
  id TEXT PRIMARY KEY,
  canonical_report_id TEXT NOT NULL REFERENCES reports(id),
  mode TEXT NOT NULL CHECK (mode IN ('auto','manual')),
  confidence REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reversed')),
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  reversed_by TEXT,
  reversed_at TEXT
);

CREATE TABLE IF NOT EXISTS duplicate_group_members (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES duplicate_groups(id) ON DELETE CASCADE,
  report_id TEXT NOT NULL REFERENCES reports(id),
  similarity REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dup_members_group ON duplicate_group_members(group_id);

-- Citizen engagement -----------------------------------------------
CREATE TABLE IF NOT EXISTS votes (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (report_id, user_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  is_official INTEGER NOT NULL DEFAULT 0,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  moderation_reason TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_report ON comments(report_id);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (report_id, user_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL,
  report_id TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);

-- Reliability indexes (mirrors migrations/0002_reliability_indexes.sql) ------
CREATE INDEX IF NOT EXISTS idx_reports_city_status ON reports(city_id, status);
CREATE INDEX IF NOT EXISTS idx_reports_city_category ON reports(city_id, category);
CREATE INDEX IF NOT EXISTS idx_reports_priority ON reports(priority_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_public_feed ON reports(is_public, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_created ON reports(reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_merged ON reports(merged_into_id);
CREATE INDEX IF NOT EXISTS idx_reports_department_status ON reports(department_id, status);
CREATE INDEX IF NOT EXISTS idx_history_report_created ON report_status_history(report_id, created_at);
CREATE INDEX IF NOT EXISTS idx_assignments_department ON assignments(department_id, is_active);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_report ON votes(report_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_reports_coordinates
BEFORE INSERT ON reports
FOR EACH ROW
WHEN NEW.lat < -90 OR NEW.lat > 90 OR NEW.lng < -180 OR NEW.lng > 180
BEGIN
  SELECT RAISE(ABORT, 'invalid coordinates');
END;
