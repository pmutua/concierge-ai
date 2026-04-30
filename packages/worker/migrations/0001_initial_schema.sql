-- =============================================================================
-- Concierge AI — Initial D1 Schema
-- =============================================================================
-- Platform database: domain registry, tenant config, subscribers, sessions,
-- channel surfaces, sub-agent registry, audit log.
--
-- Source: docs/03-worker-runtime-design.md §4.2–4.4, §5.3
-- =============================================================================

-- Domain Registry (§4.2)
CREATE TABLE IF NOT EXISTS domain_registry (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'beta', 'deprecated')),
  skill_packs     TEXT NOT NULL DEFAULT '[]',
  default_sub_agents TEXT NOT NULL DEFAULT '[]',
  min_plan        TEXT NOT NULL DEFAULT 'starter',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Sub-Agent Registry (§4.3)
CREATE TABLE IF NOT EXISTS sub_agent_registry (
  id              TEXT PRIMARY KEY,
  domain_id       TEXT NOT NULL REFERENCES domain_registry(id),
  name            TEXT NOT NULL,
  workflow_class  TEXT NOT NULL DEFAULT 'SUBSCRIBER_FACING' CHECK (workflow_class IN ('ADMIN_ONLY', 'SUBSCRIBER_FACING', 'BOTH')),
  workflow_type   TEXT NOT NULL DEFAULT 'SINGLE_TURN' CHECK (workflow_type IN ('SINGLE_TURN', 'MULTI_TURN', 'LONG_RUNNING')),
  trigger_intents TEXT NOT NULL DEFAULT '[]',
  skill_packs     TEXT NOT NULL DEFAULT '[]',
  tools           TEXT NOT NULL DEFAULT '[]',
  langopay_calls  TEXT NOT NULL DEFAULT '[]',
  access_roles    TEXT NOT NULL DEFAULT '["subscriber","admin","operator"]',
  source          TEXT NOT NULL DEFAULT 'concierge' CHECK (source IN ('concierge', 'marketplace', 'custom')),
  author_id       TEXT,
  schema_version  TEXT NOT NULL DEFAULT '1.0',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sub_agent_domain ON sub_agent_registry(domain_id);

-- Tenants
CREATE TABLE IF NOT EXISTS tenants (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  plan            TEXT NOT NULL DEFAULT 'starter' CHECK (plan IN ('starter', 'growth', 'professional', 'enterprise')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'onboarding', 'suspended', 'churned')),
  domain_id       TEXT NOT NULL REFERENCES domain_registry(id),
  admin_email     TEXT,
  admin_phone     TEXT,
  config          TEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tenant Sub-Agent Configuration (§4.4)
CREATE TABLE IF NOT EXISTS tenant_sub_agents (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  sub_agent_id    TEXT REFERENCES sub_agent_registry(id),
  is_custom       INTEGER NOT NULL DEFAULT 0,
  custom_config   TEXT NOT NULL DEFAULT '{}',
  custom_tools    TEXT NOT NULL DEFAULT '[]',
  enabled         INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tenant_sub_agents_tenant ON tenant_sub_agents(tenant_id);

-- Tenant Channel Surfaces (§5.3)
CREATE TABLE IF NOT EXISTS tenant_channels (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id),
  channel_type        TEXT NOT NULL CHECK (channel_type IN ('whatsapp', 'telegram', 'ussd', 'web')),
  channel_identifier  TEXT NOT NULL,
  domain_id           TEXT NOT NULL REFERENCES domain_registry(id),
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'suspended')),
  webhook_secret      TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_channels_identifier ON tenant_channels(channel_type, channel_identifier);
CREATE INDEX IF NOT EXISTS idx_tenant_channels_tenant ON tenant_channels(tenant_id);

-- Concierge Internal Channel Surfaces
CREATE TABLE IF NOT EXISTS internal_channels (
  id                  TEXT PRIMARY KEY,
  channel_type        TEXT NOT NULL CHECK (channel_type IN ('whatsapp', 'telegram', 'ussd', 'web')),
  channel_identifier  TEXT NOT NULL,
  target_agent        TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_internal_channels_identifier ON internal_channels(channel_type, channel_identifier);

-- Subscribers
CREATE TABLE IF NOT EXISTS subscribers (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  domain_id       TEXT NOT NULL,
  phone           TEXT NOT NULL,
  name            TEXT,
  role            TEXT NOT NULL DEFAULT 'subscriber' CHECK (role IN ('subscriber', 'admin', 'operator')),
  plan_tier       TEXT NOT NULL DEFAULT 'starter',
  kyc_status      TEXT NOT NULL DEFAULT 'none' CHECK (kyc_status IN ('none', 'basic', 'full')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'onboarding', 'suspended')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_phone_tenant ON subscribers(phone, tenant_id, domain_id);
CREATE INDEX IF NOT EXISTS idx_subscribers_tenant ON subscribers(tenant_id);

-- Active Workflows (sub-agent tracking)
CREATE TABLE IF NOT EXISTS active_workflows (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL,
  domain_id       TEXT NOT NULL,
  subscriber_id   TEXT NOT NULL REFERENCES subscribers(id),
  sub_agent_id    TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'awaiting_input', 'completed', 'error', 'cancelled')),
  context         TEXT NOT NULL DEFAULT '{}',
  started_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at    TEXT
);

CREATE INDEX IF NOT EXISTS idx_workflows_subscriber ON active_workflows(subscriber_id, status);
CREATE INDEX IF NOT EXISTS idx_workflows_tenant ON active_workflows(tenant_id, status);

-- Audit Log
CREATE TABLE IF NOT EXISTS audit_log (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT,
  actor_type      TEXT NOT NULL CHECK (actor_type IN ('system', 'admin', 'subscriber', 'agent')),
  actor_id        TEXT NOT NULL,
  action          TEXT NOT NULL,
  resource_type   TEXT NOT NULL,
  resource_id     TEXT,
  metadata        TEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_log(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log(action, created_at);

-- =============================================================================
-- Seed Data: Initial Domains (from BRD §6)
-- =============================================================================

INSERT OR IGNORE INTO domain_registry (id, name, description, skill_packs, default_sub_agents, min_plan) VALUES
  ('real-estate', 'Real Estate', 'Property management, rent collection, tenant onboarding', '["langopay-payment","document-generation","sms-reminder"]', '["re.onboarding","re.rent-collection","re.maintenance","re.lease-management","re.statements"]', 'starter'),
  ('healthcare', 'Healthcare', 'Patient management, appointments, billing', '["langopay-payment","sms-reminder","appointment-scheduler"]', '["health.onboarding","health.appointments","health.billing","health.records"]', 'growth'),
  ('hospitality', 'Hospitality', 'Hotel bookings, guest services, POS', '["langopay-payment","booking-engine"]', '["hosp.onboarding","hosp.reservations","hosp.guest-services","hosp.billing"]', 'starter');
