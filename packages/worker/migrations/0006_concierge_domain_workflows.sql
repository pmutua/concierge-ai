-- =============================================================================
-- Concierge AI — Domain Workflow Refactor Migration
-- =============================================================================
-- Adds: customers, conversations, messages, kb_documents, faq_entries,
--       tenant_units (landlord), orders + order_items (retail)
-- Updates: domain_registry seeds to 5 domains (hotel, clinic, real_estate,
--          landlord, retail). Removes sacco references.
-- Updates: tenant_channels channel_type CHECK to include 'sms'.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Customers (end-users who message the business)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS customers (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  phone           TEXT NOT NULL,
  name            TEXT,
  channel         TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'telegram', 'sms', 'web')),
  conversation_count INTEGER NOT NULL DEFAULT 0,
  total_paid      REAL NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_phone_tenant ON customers(phone, tenant_id);
CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers(tenant_id);

-- ---------------------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS conversations (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  customer_id     TEXT NOT NULL REFERENCES customers(id),
  channel         TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'telegram', 'sms', 'web')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'escalated')),
  last_message    TEXT NOT NULL DEFAULT '',
  message_count   INTEGER NOT NULL DEFAULT 0,
  flow_state      TEXT,                          -- current state in ConversationFlow
  flow_context    TEXT NOT NULL DEFAULT '{}',     -- JSON: session vars for flow engine
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_conversations_tenant ON conversations(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_conversations_customer ON conversations(customer_id);

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  role            TEXT NOT NULL CHECK (role IN ('customer', 'assistant', 'owner', 'system')),
  content         TEXT NOT NULL,
  intent          TEXT,                          -- classified intent if role=customer
  confidence      REAL,                          -- intent classification confidence
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- Knowledge Base Documents
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS kb_documents (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  filename        TEXT NOT NULL,
  mime_type       TEXT NOT NULL,
  category        TEXT NOT NULL DEFAULT 'reference' CHECK (category IN ('reference', 'inventory', 'catalog', 'faq_source', 'other')),
  r2_key          TEXT NOT NULL,                 -- R2 object key for the raw file
  row_count       INTEGER,                       -- for structured files (CSV/Excel)
  chunk_count     INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'indexed', 'failed')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_kb_docs_tenant ON kb_documents(tenant_id, category);

-- ---------------------------------------------------------------------------
-- FAQ Entries (manually created or bulk-imported from spreadsheet)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS faq_entries (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  question        TEXT NOT NULL,
  answer          TEXT NOT NULL,
  usage_count     INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_faq_tenant ON faq_entries(tenant_id);

-- ---------------------------------------------------------------------------
-- Tenant Units — Landlord Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenant_units (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  unit_number     TEXT NOT NULL,
  customer_id     TEXT REFERENCES customers(id), -- the renter (null = vacant)
  monthly_rent    REAL NOT NULL DEFAULT 0,
  security_deposit REAL NOT NULL DEFAULT 0,
  lease_start     TEXT,
  lease_end       TEXT,
  reminder_day    INTEGER NOT NULL DEFAULT 1,    -- day of month to send rent reminder
  status          TEXT NOT NULL DEFAULT 'vacant' CHECK (status IN ('active', 'vacating', 'vacant')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tenant_units_tenant ON tenant_units(tenant_id, status);

-- ---------------------------------------------------------------------------
-- Rent Payments — Landlord Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rent_payments (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  unit_id         TEXT NOT NULL REFERENCES tenant_units(id),
  customer_id     TEXT NOT NULL REFERENCES customers(id),
  month           TEXT NOT NULL,                 -- "2026-04"
  amount          REAL NOT NULL,
  payment_id      TEXT,                          -- links to payment_transactions
  mpesa_receipt   TEXT,
  paid_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rent_payments_unit ON rent_payments(unit_id, month);
CREATE INDEX IF NOT EXISTS idx_rent_payments_tenant ON rent_payments(tenant_id, month);

-- ---------------------------------------------------------------------------
-- Orders — Retail Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS orders (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  customer_id     TEXT NOT NULL REFERENCES customers(id),
  conversation_id TEXT REFERENCES conversations(id),
  subtotal        REAL NOT NULL DEFAULT 0,
  delivery_fee    REAL NOT NULL DEFAULT 0,
  total           REAL NOT NULL DEFAULT 0,
  delivery_address TEXT,
  fulfillment     TEXT NOT NULL DEFAULT 'delivery' CHECK (fulfillment IN ('delivery', 'pickup')),
  status          TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  payment_id      TEXT,
  estimated_delivery TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);

-- ---------------------------------------------------------------------------
-- Order Items — Retail Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS order_items (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id),
  product_id      TEXT NOT NULL,
  product_name    TEXT NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 1,
  unit_price      REAL NOT NULL,
  total           REAL NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- ---------------------------------------------------------------------------
-- Update domain_registry seeds: 5 domains (hotel, clinic, real_estate,
-- landlord, retail). Remove old seeds and reinsert.
-- ---------------------------------------------------------------------------

DELETE FROM domain_registry WHERE id IN ('real-estate', 'healthcare', 'hospitality');

INSERT OR IGNORE INTO domain_registry (id, name, description, skill_packs, default_sub_agents, min_plan) VALUES
  ('hotel', 'Hotel & Short-Stay Rental',
   'Room bookings, availability checks, deposit collection, guest services',
   '["langopay-payment","booking-engine","sms-reminder"]',
   '[]', 'starter'),

  ('clinic', 'Clinic & Private Practice',
   'Appointment booking, doctor scheduling, consultation fees, patient queries',
   '["langopay-payment","appointment-scheduler","sms-reminder"]',
   '[]', 'starter'),

  ('real_estate', 'Real Estate Agent',
   'Property listings, viewings, holding deposits, mortgage referrals',
   '["langopay-payment","sms-reminder"]',
   '[]', 'starter'),

  ('landlord', 'Landlord / Property Manager',
   'Rent collection, payment reminders, maintenance requests, tenant management',
   '["langopay-payment","sms-reminder","rent-scheduler"]',
   '[]', 'starter'),

  ('retail', 'Retail & WhatsApp Shop',
   'Product catalog, order taking, payment collection, delivery tracking',
   '["langopay-payment","order-management","sms-reminder"]',
   '[]', 'starter');

-- ---------------------------------------------------------------------------
-- Add domain column to tenants if it doesn't exist (compat with 0001 domain_id)
-- D1 doesn't support ALTER TABLE ADD COLUMN IF NOT EXISTS, so we use a
-- workaround: the column already exists as domain_id from 0001.
-- We just need to ensure new domain IDs work.
-- ---------------------------------------------------------------------------

-- Update any tenants pointing to old domain IDs
UPDATE tenants SET domain_id = 'hotel' WHERE domain_id = 'hospitality';
UPDATE tenants SET domain_id = 'clinic' WHERE domain_id = 'healthcare';
UPDATE tenants SET domain_id = 'real_estate' WHERE domain_id = 'real-estate';

-- Update tenant_channels too
UPDATE tenant_channels SET domain_id = 'hotel' WHERE domain_id = 'hospitality';
UPDATE tenant_channels SET domain_id = 'clinic' WHERE domain_id = 'healthcare';
UPDATE tenant_channels SET domain_id = 'real_estate' WHERE domain_id = 'real-estate';

-- Update subscribers
UPDATE subscribers SET domain_id = 'hotel' WHERE domain_id = 'hospitality';
UPDATE subscribers SET domain_id = 'clinic' WHERE domain_id = 'healthcare';
UPDATE subscribers SET domain_id = 'real_estate' WHERE domain_id = 'real-estate';

-- Update active_workflows
UPDATE active_workflows SET domain_id = 'hotel' WHERE domain_id = 'hospitality';
UPDATE active_workflows SET domain_id = 'clinic' WHERE domain_id = 'healthcare';
UPDATE active_workflows SET domain_id = 'real_estate' WHERE domain_id = 'real-estate';
