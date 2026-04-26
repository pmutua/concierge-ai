-- =============================================================================
-- 0011: Agent Performance & System Monitoring Tables
-- =============================================================================
-- Tracks AI model calls, agent performance, webhook delivery, and errors.

-- AI model inference tracking
CREATE TABLE IF NOT EXISTS ai_model_calls (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL,
  domain_id     TEXT,
  call_type     TEXT NOT NULL CHECK (call_type IN ('intent_parse', 'inline_response', 'sub_agent', 'rag_retrieval')),
  model         TEXT NOT NULL DEFAULT 'llama-3.1-8b',
  input_tokens  INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  latency_ms    INTEGER NOT NULL,
  success       INTEGER NOT NULL DEFAULT 1,
  error_code    TEXT,
  error_message TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_model_calls_tenant ON ai_model_calls(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_model_calls_type ON ai_model_calls(call_type, created_at);

-- Daily agent performance rollups
CREATE TABLE IF NOT EXISTS agent_performance_daily (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL,
  domain_id         TEXT NOT NULL,
  date              TEXT NOT NULL,
  total_messages     INTEGER NOT NULL DEFAULT 0,
  auto_resolved     INTEGER NOT NULL DEFAULT 0,
  escalated         INTEGER NOT NULL DEFAULT 0,
  avg_response_ms   REAL DEFAULT 0,
  avg_confidence    REAL DEFAULT 0,
  ai_calls_total    INTEGER NOT NULL DEFAULT 0,
  ai_calls_failed   INTEGER NOT NULL DEFAULT 0,
  unique_subscribers INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_perf_daily ON agent_performance_daily(tenant_id, domain_id, date);

-- Webhook delivery tracking
CREATE TABLE IF NOT EXISTS webhook_delivery_log (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL,
  channel       TEXT NOT NULL,
  subscriber_id TEXT,
  direction     TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  status        TEXT NOT NULL CHECK (status IN ('success', 'failed', 'timeout')),
  latency_ms    INTEGER,
  error_message TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webhook_delivery_tenant ON webhook_delivery_log(tenant_id, created_at);

-- Structured error events (beyond console.log)
CREATE TABLE IF NOT EXISTS error_events (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT,
  domain_id     TEXT,
  category      TEXT NOT NULL CHECK (category IN ('ai_model', 'database', 'queue', 'webhook', 'auth', 'payment', 'system')),
  severity      TEXT NOT NULL CHECK (severity IN ('warning', 'error', 'critical')),
  message       TEXT NOT NULL,
  stack_hash    TEXT,
  metadata      TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_error_events_cat ON error_events(category, created_at);
CREATE INDEX IF NOT EXISTS idx_error_events_sev ON error_events(severity, created_at);
