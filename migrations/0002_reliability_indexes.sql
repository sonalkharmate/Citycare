-- Reliability and performance indexes.
-- Additive only: safe to run against an existing database that was created with 0001.

-- Reporting and authority queues -------------------------------------
CREATE INDEX IF NOT EXISTS idx_reports_city_status ON reports(city_id, status);
CREATE INDEX IF NOT EXISTS idx_reports_city_category ON reports(city_id, category);
CREATE INDEX IF NOT EXISTS idx_reports_priority ON reports(priority_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_public_feed ON reports(is_public, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_created ON reports(reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_merged ON reports(merged_into_id);
CREATE INDEX IF NOT EXISTS idx_reports_department_status ON reports(department_id, status);

-- Timelines and assignment history ------------------------------------
CREATE INDEX IF NOT EXISTS idx_history_report_created ON report_status_history(report_id, created_at);
CREATE INDEX IF NOT EXISTS idx_assignments_department ON assignments(department_id, is_active);

-- Notifications and engagement ----------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_report ON votes(report_id);

-- Retention jobs -------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor_id, created_at DESC);

-- Guard against impossible coordinates (kept as a table-level check so new rows
-- cannot be inserted with invalid latitude/longitude).
CREATE TRIGGER IF NOT EXISTS trg_reports_coordinates
BEFORE INSERT ON reports
FOR EACH ROW
WHEN NEW.lat < -90 OR NEW.lat > 90 OR NEW.lng < -180 OR NEW.lng > 180
BEGIN
  SELECT RAISE(ABORT, 'invalid coordinates');
END;
