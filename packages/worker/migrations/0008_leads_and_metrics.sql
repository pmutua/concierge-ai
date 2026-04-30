-- =============================================================================
-- Concierge AI MAP — Lead Pipeline + Analytics Tables
-- =============================================================================
-- Adds: leads table for lead qualification pipeline,
--        conversation_metrics for real analytics tracking.
-- =============================================================================

-- Lead Pipeline
CREATE TABLE IF NOT EXISTS leads (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id      TEXT NOT NULL,
  phone              TEXT NOT NULL,
  name               TEXT,
  channel            TEXT NOT NULL DEFAULT 'web',
  domain_id          TEXT NOT NULL,
  stage              TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'qualified', 'contacted', 'converted', 'lost')),
  score              INTEGER NOT NULL DEFAULT 10,
  signals            TEXT NOT NULL DEFAULT '{}',
  intent_id          TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_leads_tenant ON leads(tenant_id, stage);
CREATE INDEX IF NOT EXISTS idx_leads_subscriber ON leads(tenant_id, subscriber_id);
CREATE INDEX IF NOT EXISTS idx_leads_score ON leads(tenant_id, score DESC);

-- Conversation Metrics (tracked per conversation for real analytics)
CREATE TABLE IF NOT EXISTS conversation_metrics (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  conversation_id    TEXT,
  subscriber_id      TEXT,
  domain_id          TEXT,
  channel            TEXT NOT NULL DEFAULT 'web',
  started_at         TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at           TEXT,
  message_count      INTEGER NOT NULL DEFAULT 1,
  auto_resolved      INTEGER NOT NULL DEFAULT 0,
  escalated          INTEGER NOT NULL DEFAULT 0,
  response_time_ms   INTEGER,
  first_intent       TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_conv_metrics_tenant ON conversation_metrics(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conv_metrics_resolved ON conversation_metrics(tenant_id, auto_resolved);
CREATE INDEX IF NOT EXISTS idx_conv_metrics_intent ON conversation_metrics(tenant_id, first_intent);
