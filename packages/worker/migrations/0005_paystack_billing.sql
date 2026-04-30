-- =============================================================================
-- Concierge AI MAP — Paystack Billing Schema (D1)
-- =============================================================================

CREATE TABLE IF NOT EXISTS billing_subscriptions (
  id                     TEXT PRIMARY KEY,
  tenant_id              TEXT NOT NULL REFERENCES tenants(id),
  subscriber_id          TEXT NOT NULL REFERENCES subscribers(id),
  email                  TEXT NOT NULL,
  amount                 REAL NOT NULL,
  currency               TEXT NOT NULL DEFAULT 'KES',
  interval               TEXT NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled', 'failed', 'pending')),
  provider               TEXT NOT NULL DEFAULT 'paystack',
  provider_customer_code TEXT,
  provider_plan_code     TEXT,
  provider_subscription_id TEXT,
  next_payment_at        TEXT,
  metadata               TEXT NOT NULL DEFAULT '{}',
  created_at             TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_billing_subscriptions_tenant
  ON billing_subscriptions(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_billing_subscriptions_provider_id
  ON billing_subscriptions(provider_subscription_id);

CREATE TABLE IF NOT EXISTS billing_events (
  id                     TEXT PRIMARY KEY,
  tenant_id              TEXT REFERENCES tenants(id),
  subscription_id        TEXT REFERENCES billing_subscriptions(id),
  provider               TEXT NOT NULL DEFAULT 'paystack',
  provider_event         TEXT NOT NULL,
  provider_reference     TEXT,
  payload                TEXT NOT NULL DEFAULT '{}',
  processed_at           TEXT NOT NULL DEFAULT (datetime('now')),
  created_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_events_unique
  ON billing_events(provider, provider_event, provider_reference);
