-- =============================================================================
-- Concierge AI MAP — Security Hardening Migration (D1)
-- =============================================================================
-- 1. Append-only triggers for audit tables (prevent UPDATE/DELETE)
-- 2. Redacted segments quarantine table (30-day retention)
-- 3. Correlation ID column on payment_events
-- 4. TENANT_AUTHZ_DENIED prevention: index for cross-tenant queries
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Append-only enforcement triggers
-- ---------------------------------------------------------------------------
-- NOTE: D1 migration runner cannot parse semicolons inside BEGIN...END blocks.
-- These triggers must be applied via `wrangler d1 execute` after migrations:
--
--   npx wrangler d1 execute concierge-platform --remote --command "CREATE TRIGGER IF NOT EXISTS trg_payment_events_no_update BEFORE UPDATE ON payment_events BEGIN SELECT RAISE(ABORT, 'payment_events is append-only: UPDATE not allowed'); END"
--   npx wrangler d1 execute concierge-platform --remote --command "CREATE TRIGGER IF NOT EXISTS trg_payment_events_no_delete BEFORE DELETE ON payment_events BEGIN SELECT RAISE(ABORT, 'payment_events is append-only: DELETE not allowed'); END"
--   npx wrangler d1 execute concierge-platform --remote --command "CREATE TRIGGER IF NOT EXISTS trg_fraud_flags_no_update BEFORE UPDATE ON fraud_flags BEGIN SELECT RAISE(ABORT, 'fraud_flags is append-only: UPDATE not allowed'); END"
--   npx wrangler d1 execute concierge-platform --remote --command "CREATE TRIGGER IF NOT EXISTS trg_fraud_flags_no_delete BEFORE DELETE ON fraud_flags BEGIN SELECT RAISE(ABORT, 'fraud_flags is append-only: DELETE not allowed'); END"
--   npx wrangler d1 execute concierge-platform --remote --command "CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only: UPDATE not allowed'); END"
--   npx wrangler d1 execute concierge-platform --remote --command "CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only: DELETE not allowed'); END"

-- ---------------------------------------------------------------------------
-- 2. Redacted Segments Quarantine Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS redacted_segments (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id   TEXT,
  correlation_id  TEXT,
  channel_type    TEXT NOT NULL,
  redacted_text   TEXT NOT NULL,
  original_hash   TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at      TEXT NOT NULL DEFAULT (datetime('now', '+30 days'))
);

CREATE INDEX IF NOT EXISTS idx_redacted_segments_tenant ON redacted_segments(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_redacted_segments_expiry ON redacted_segments(expires_at);

-- ---------------------------------------------------------------------------
-- 3. Correlation ID on payment_events
-- (Already applied — D1 partial migration applied this before trigger error)
-- ---------------------------------------------------------------------------

-- ALTER TABLE payment_events ADD COLUMN correlation_id TEXT;
CREATE INDEX IF NOT EXISTS idx_payment_events_correlation ON payment_events(correlation_id);

-- ---------------------------------------------------------------------------
-- 4. Rate Limiting Tracking Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rate_limit_violations (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id   TEXT,
  key             TEXT NOT NULL,
  window_start    TEXT NOT NULL,
  request_count   INTEGER NOT NULL DEFAULT 1,
  limit_value     INTEGER NOT NULL,
  blocked         INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_tenant ON rate_limit_violations(tenant_id, created_at);
