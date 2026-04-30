-- =============================================================================
-- Concierge AI MAP — Feature Tables (D1)
-- =============================================================================
-- Adds tables for: receipts, churn events, SACCO/chama tracking, product
-- catalogue, and Swahili intent logs.
-- =============================================================================

-- Receipts (generated after confirmed payments)
CREATE TABLE IF NOT EXISTS receipts (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id      TEXT NOT NULL REFERENCES subscribers(id),
  intent_id          TEXT REFERENCES payment_intents(id),
  receipt_number     TEXT NOT NULL,
  amount             REAL NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'KES',
  payer_name         TEXT,
  payer_phone        TEXT,
  description        TEXT,
  transaction_ref    TEXT,
  r2_key             TEXT,
  channel_sent       TEXT NOT NULL DEFAULT '[]',
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_receipts_tenant ON receipts(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_receipts_subscriber ON receipts(subscriber_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_number ON receipts(tenant_id, receipt_number);

-- Churn Events (signals detected by churn detector)
CREATE TABLE IF NOT EXISTS churn_events (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id      TEXT NOT NULL REFERENCES subscribers(id),
  signal_type        TEXT NOT NULL,
  risk_level         TEXT NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high')),
  score              INTEGER NOT NULL DEFAULT 0,
  details            TEXT NOT NULL DEFAULT '{}',
  resolved           INTEGER NOT NULL DEFAULT 0,
  resolved_at        TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_churn_events_tenant ON churn_events(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_churn_events_subscriber ON churn_events(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_churn_events_risk ON churn_events(risk_level, resolved);

-- Chama/SACCO Groups
CREATE TABLE IF NOT EXISTS chama_groups (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  name               TEXT NOT NULL,
  contribution_amount REAL NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'KES',
  frequency          TEXT NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('weekly', 'biweekly', 'monthly')),
  next_due_date      TEXT,
  paybill_or_till    TEXT,
  members_count      INTEGER NOT NULL DEFAULT 0,
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chama_groups_tenant ON chama_groups(tenant_id);

-- Chama Contributions (individual payments)
CREATE TABLE IF NOT EXISTS chama_contributions (
  id                 TEXT PRIMARY KEY,
  group_id           TEXT NOT NULL REFERENCES chama_groups(id),
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  member_name        TEXT NOT NULL,
  member_phone       TEXT,
  amount             REAL NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'KES',
  mpesa_ref          TEXT,
  period             TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'missed', 'late')),
  due_date           TEXT,
  paid_at            TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chama_contributions_group ON chama_contributions(group_id, period);
CREATE INDEX IF NOT EXISTS idx_chama_contributions_tenant ON chama_contributions(tenant_id);

-- Product Catalogue
CREATE TABLE IF NOT EXISTS catalogue_items (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  name               TEXT NOT NULL,
  description        TEXT,
  price              REAL NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'KES',
  category           TEXT,
  image_r2_key       TEXT,
  stock_quantity     INTEGER,
  sku                TEXT,
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'out_of_stock', 'discontinued')),
  restock_date       TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_catalogue_tenant ON catalogue_items(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_catalogue_category ON catalogue_items(tenant_id, category);

-- Swahili Intent Logs (for training and analytics)
CREATE TABLE IF NOT EXISTS intent_logs (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id      TEXT,
  raw_message        TEXT NOT NULL,
  detected_language  TEXT NOT NULL DEFAULT 'en',
  parsed_intent      TEXT NOT NULL,
  confidence         REAL NOT NULL DEFAULT 0,
  channel            TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_intent_logs_tenant ON intent_logs(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_intent_logs_intent ON intent_logs(parsed_intent);
