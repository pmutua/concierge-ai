-- =============================================================================
-- Migration 0012: KDPA (Kenya Data Protection Act 2019) Compliance
-- =============================================================================
-- Addresses: consent management, data subject rights, breach registry,
-- automated decision transparency, and data retention tracking.

-- 1. Consent records — stores all consent decisions per subscriber
CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  subscriber_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'data_processing',  -- data_processing, marketing, profiling, kyc
  consent_given INTEGER NOT NULL DEFAULT 0,        -- 1 = given, 0 = withdrawn
  privacy_policy_version TEXT,                     -- e.g. "1.0.0"
  collection_method TEXT NOT NULL DEFAULT 'chat',  -- chat, web, api, sms
  given_at TEXT NOT NULL DEFAULT (datetime('now')),
  withdrawn_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_consent_subscriber ON consent_records(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_consent_tenant ON consent_records(tenant_id);

-- 2. Add consent tracking to subscribers table
ALTER TABLE subscribers ADD COLUMN consent_accepted_at TEXT;
ALTER TABLE subscribers ADD COLUMN privacy_policy_version TEXT;
ALTER TABLE subscribers ADD COLUMN data_processing_consent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE subscribers ADD COLUMN profiling_opt_out INTEGER NOT NULL DEFAULT 0;

-- 3. Data subject access requests — tracks DSAR lifecycle
CREATE TABLE IF NOT EXISTS data_subject_requests (
  id TEXT PRIMARY KEY,
  subscriber_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  request_type TEXT NOT NULL,   -- access, export, erasure, rectification, objection
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, processing, completed, rejected
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  export_url TEXT,              -- R2 path for exported data
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_dsar_subscriber ON data_subject_requests(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_dsar_tenant ON data_subject_requests(tenant_id);
CREATE INDEX IF NOT EXISTS idx_dsar_status ON data_subject_requests(status);

-- 4. Breach registry — tracks data breach incidents and ODPC notifications
CREATE TABLE IF NOT EXISTS data_breaches (
  id TEXT PRIMARY KEY,
  severity TEXT NOT NULL DEFAULT 'low',  -- low, medium, high, critical
  summary TEXT NOT NULL,
  affected_count INTEGER NOT NULL DEFAULT 0,
  affected_tenants TEXT,                 -- JSON array of tenant IDs
  detected_at TEXT NOT NULL DEFAULT (datetime('now')),
  odpc_notified_at TEXT,                 -- must be within 72h of detected_at
  odpc_reference TEXT,
  user_notified_at TEXT,
  remediation_notes TEXT,
  status TEXT NOT NULL DEFAULT 'open',   -- open, investigating, notified, resolved
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Automated decision log — transparency for AI/automated decisions
CREATE TABLE IF NOT EXISTS automated_decisions (
  id TEXT PRIMARY KEY,
  subscriber_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  decision_type TEXT NOT NULL,     -- fraud_block, lead_score, churn_flag, intent_classify
  decision_result TEXT NOT NULL,   -- e.g. "blocked", "high_risk", "score:85"
  confidence REAL,
  explanation TEXT,                -- human-readable reason
  appealable INTEGER NOT NULL DEFAULT 1,
  appealed INTEGER NOT NULL DEFAULT 0,
  appeal_result TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_autodecision_subscriber ON automated_decisions(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_autodecision_tenant ON automated_decisions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_autodecision_type ON automated_decisions(decision_type);

-- 6. Data retention schedule — tracks what to purge and when
CREATE TABLE IF NOT EXISTS retention_schedule (
  id TEXT PRIMARY KEY,
  data_type TEXT NOT NULL UNIQUE,         -- conversations, messages, audit_log, kyc_docs, etc.
  retention_days INTEGER NOT NULL,
  archive_after_days INTEGER,             -- archive to R2 before purge
  description TEXT,
  last_purge_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed retention schedule per BRD spec
INSERT OR IGNORE INTO retention_schedule (id, data_type, retention_days, archive_after_days, description)
VALUES
  ('ret_conversations', 'conversations', 30, 30, 'Active conversations retained 30 days, then archived to R2'),
  ('ret_messages', 'messages', 30, 30, 'Messages follow conversation retention'),
  ('ret_audit_log', 'audit_log', 90, 90, 'Audit logs retained 90 days in D1, archived to R2 for 2 years'),
  ('ret_redacted_segments', 'redacted_segments', 30, NULL, 'Redacted PIN segments purged after 30 days'),
  ('ret_kyc_documents', 'kyc_documents', 2555, NULL, '7 years per Kenya KYC regulations'),
  ('ret_compliance_logs', 'compliance_logs', 2555, NULL, '7 years for regulatory compliance'),
  ('ret_transactions', 'transactions', 2555, NULL, '7 years per financial regulation'),
  ('ret_ai_model_calls', 'ai_model_calls', 90, NULL, 'AI call metrics retained 90 days'),
  ('ret_error_events', 'error_events', 90, NULL, 'Error events retained 90 days');
