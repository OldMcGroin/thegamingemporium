-- Additive migration. Existing ai_reports rows, status values and timestamps are preserved.
CREATE TABLE IF NOT EXISTS ai_report_approval (
  report_id INTEGER PRIMARY KEY REFERENCES ai_reports(id) ON DELETE CASCADE,
  lease_token TEXT,
  lease_until INTEGER NOT NULL
);
