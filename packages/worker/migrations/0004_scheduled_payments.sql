-- =============================================================================
-- Concierge AI MAP — Scheduled Payments Schema (D1)
-- =============================================================================
-- Adds scheduler state for one-time and recurring payment execution.
-- =============================================================================

CREATE TABLE IF NOT EXISTS scheduled_payments (
  id                   TEXT PRIMARY KEY,
  tenant_id            TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id        TEXT NOT NULL REFERENCES subscribers(id),
  domain_id            TEXT NOT NULL,
  subscriber_phone     TEXT NOT NULL,
  amount               REAL NOT NULL,
  currency             TEXT NOT NULL DEFAULT 'KES',
  description          TEXT,
  schedule_type        TEXT NOT NULL CHECK (schedule_type IN ('one_time', 'recurring')),
  recurrence_interval  TEXT CHECK (recurrence_interval IN ('daily', 'weekly', 'monthly')),
  next_run_at          TEXT NOT NULL,
  last_run_at          TEXT,
  remaining_runs       INTEGER,
  status               TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled', 'completed', 'failed')),
  metadata             TEXT NOT NULL DEFAULT '{}',
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_scheduled_payments_tenant_status
  ON scheduled_payments(tenant_id, status, next_run_at);
CREATE INDEX IF NOT EXISTS idx_scheduled_payments_subscriber
  ON scheduled_payments(subscriber_id, created_at);
