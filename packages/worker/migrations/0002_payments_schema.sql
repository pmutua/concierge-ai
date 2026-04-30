-- =============================================================================
-- Concierge AI MAP — Payments Schema (D1)
-- =============================================================================
-- Adds payment lifecycle tables: intents, transactions, events, fraud flags,
-- idempotency keys.
-- =============================================================================

-- Payment Intents
CREATE TABLE IF NOT EXISTS payment_intents (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id      TEXT NOT NULL REFERENCES subscribers(id),
  domain_id          TEXT NOT NULL,
  amount             REAL NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'KES',
  channel            TEXT NOT NULL DEFAULT 'mpesa',
  status             TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'pending', 'completed', 'failed', 'cancelled')),
  description        TEXT,
  idempotency_key    TEXT NOT NULL,
  mpesa_reference    TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payment_intents_tenant ON payment_intents(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payment_intents_subscriber ON payment_intents(subscriber_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_intents_idempotency ON payment_intents(tenant_id, idempotency_key);

-- Payment Transactions (provider-specific)
CREATE TABLE IF NOT EXISTS payment_transactions (
  id                 TEXT PRIMARY KEY,
  intent_id          TEXT NOT NULL REFERENCES payment_intents(id),
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  provider           TEXT NOT NULL DEFAULT 'mpesa',
  provider_txn_id    TEXT,
  provider_ref       TEXT,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'reversed')),
  fee_amount         REAL DEFAULT 0,
  raw_payload        TEXT NOT NULL DEFAULT '{}',
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_intent ON payment_transactions(intent_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_tenant ON payment_transactions(tenant_id, created_at);

-- Payment Events (audit trail)
CREATE TABLE IF NOT EXISTS payment_events (
  id                 TEXT PRIMARY KEY,
  intent_id          TEXT NOT NULL REFERENCES payment_intents(id),
  transaction_id     TEXT,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  event_type         TEXT NOT NULL,
  status             TEXT NOT NULL,
  message            TEXT,
  metadata           TEXT NOT NULL DEFAULT '{}',
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payment_events_intent ON payment_events(intent_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payment_events_tenant ON payment_events(tenant_id, created_at);

-- Fraud Flags
CREATE TABLE IF NOT EXISTS fraud_flags (
  id                 TEXT PRIMARY KEY,
  intent_id          TEXT NOT NULL REFERENCES payment_intents(id),
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  rule_id            TEXT NOT NULL,
  severity           TEXT NOT NULL DEFAULT 'low' CHECK (severity IN ('low', 'medium', 'high')),
  reason             TEXT NOT NULL,
  metadata           TEXT NOT NULL DEFAULT '{}',
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_fraud_flags_intent ON fraud_flags(intent_id, created_at);
CREATE INDEX IF NOT EXISTS idx_fraud_flags_tenant ON fraud_flags(tenant_id, created_at);

-- Idempotency Keys (optional additional guard)
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  key                TEXT NOT NULL,
  scope              TEXT NOT NULL,
  request_hash       TEXT NOT NULL,
  response_snapshot  TEXT NOT NULL DEFAULT '{}',
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at         TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_idempotency_unique ON idempotency_keys(tenant_id, key, scope);
CREATE INDEX IF NOT EXISTS idx_idempotency_expiry ON idempotency_keys(expires_at);
