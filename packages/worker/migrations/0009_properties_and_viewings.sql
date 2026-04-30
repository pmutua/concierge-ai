-- =============================================================================
-- Concierge AI — Properties, Viewings & Maintenance (D1)
-- =============================================================================
-- Adds: properties table (real_estate domain), property_viewings,
--       maintenance_tickets (landlord domain).
-- Seeds: test properties for Nyumba Realtors, test units for Kijani Properties.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Properties — Real Estate Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS properties (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  title              TEXT NOT NULL,
  description        TEXT,
  property_type      TEXT NOT NULL DEFAULT 'apartment' CHECK (property_type IN ('apartment', 'house', 'studio', 'bedsitter', 'land', 'commercial', 'townhouse')),
  listing_type       TEXT NOT NULL DEFAULT 'rent' CHECK (listing_type IN ('rent', 'sale')),
  bedrooms           INTEGER NOT NULL DEFAULT 1,
  bathrooms          INTEGER NOT NULL DEFAULT 1,
  price              REAL NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'KES',
  location_name      TEXT NOT NULL,
  location_area      TEXT,
  amenities          TEXT NOT NULL DEFAULT '[]',
  images             TEXT NOT NULL DEFAULT '[]',
  agent_phone        TEXT,
  featured           INTEGER NOT NULL DEFAULT 0,
  availability       TEXT NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'reserved', 'rented', 'sold')),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_properties_tenant ON properties(tenant_id, availability);
CREATE INDEX IF NOT EXISTS idx_properties_type ON properties(tenant_id, property_type, listing_type);
CREATE INDEX IF NOT EXISTS idx_properties_location ON properties(tenant_id, location_area);
CREATE INDEX IF NOT EXISTS idx_properties_price ON properties(tenant_id, price);

-- ---------------------------------------------------------------------------
-- Property Viewings — Real Estate Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS property_viewings (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  property_id        TEXT NOT NULL REFERENCES properties(id),
  subscriber_id      TEXT NOT NULL,
  subscriber_phone   TEXT,
  subscriber_name    TEXT,
  viewing_date       TEXT NOT NULL,
  viewing_time       TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show')),
  agent_notes        TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_viewings_tenant ON property_viewings(tenant_id, viewing_date);
CREATE INDEX IF NOT EXISTS idx_viewings_property ON property_viewings(property_id, status);
CREATE INDEX IF NOT EXISTS idx_viewings_subscriber ON property_viewings(subscriber_id);

-- ---------------------------------------------------------------------------
-- Maintenance Tickets — Landlord Domain
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS maintenance_tickets (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  unit_id            TEXT NOT NULL REFERENCES tenant_units(id),
  subscriber_id      TEXT NOT NULL,
  subscriber_phone   TEXT,
  category           TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('plumbing', 'electrical', 'structural', 'pest', 'appliance', 'other')),
  description        TEXT NOT NULL,
  priority           TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'emergency')),
  status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  resolved_at        TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_maintenance_tenant ON maintenance_tickets(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_maintenance_unit ON maintenance_tickets(unit_id);

-- ===========================================================================
-- Seed Data — Nyumba Realtors Properties
-- ===========================================================================

INSERT OR IGNORE INTO properties (id, tenant_id, title, description, property_type, listing_type, bedrooms, bathrooms, price, location_name, location_area, amenities, agent_phone, featured, availability) VALUES
  ('prop_re_01', 'ten_realestate_01', '2BR Apartment in Kilimani', 'Modern 2-bedroom apartment with open-plan kitchen, balcony, and city views. Master en-suite. Near Yaya Centre.', 'apartment', 'rent', 2, 2, 65000, 'Argwings Kodhek Rd, Kilimani', 'kilimani', '["parking","gym","swimming pool","24hr security","elevator"]', '+254700200003', 1, 'available'),

  ('prop_re_02', 'ten_realestate_01', '3BR House in Karen', 'Spacious 3-bedroom bungalow on half-acre. Large garden, servant quarters, borehole water. Quiet neighborhood.', 'house', 'rent', 3, 2, 120000, 'Karen Hardy, Karen', 'karen', '["garden","parking","servant quarters","borehole","security"]', '+254700200003', 1, 'available'),

  ('prop_re_03', 'ten_realestate_01', 'Studio in Westlands', 'Cozy studio apartment, fully furnished, high-speed WiFi. Walking distance to Sarit Centre.', 'studio', 'rent', 0, 1, 35000, 'Westlands Rd, Westlands', 'westlands', '["furnished","wifi","parking","security"]', '+254700200003', 0, 'available'),

  ('prop_re_04', 'ten_realestate_01', '1BR Apartment in Lavington', 'One-bedroom apartment in a gated community. Gym, rooftop terrace, and backup generator.', 'apartment', 'rent', 1, 1, 45000, 'James Gichuru Rd, Lavington', 'lavington', '["gym","rooftop terrace","generator","parking","security"]', '+254700200003', 0, 'available'),

  ('prop_re_05', 'ten_realestate_01', '4BR Townhouse in Kileleshwa', 'Executive 4-bed townhouse with family room, DSQ, and private parking. Near Riverside.', 'townhouse', 'rent', 4, 3, 180000, 'Oloitoktok Rd, Kileleshwa', 'kileleshwa', '["dsq","parking","garden","security","generator"]', '+254700200003', 1, 'available'),

  ('prop_re_06', 'ten_realestate_01', 'Bedsitter in Hurlingham', 'Affordable bedsitter near CBD. Water and electricity included. Shared parking.', 'bedsitter', 'rent', 0, 1, 18000, 'Lenana Rd, Hurlingham', 'hurlingham', '["water included","electricity included"]', '+254700200003', 0, 'available'),

  ('prop_re_07', 'ten_realestate_01', '3BR Apartment for Sale in Kilimani', 'Brand new 3-bed apartment for sale. Modern finishes, large balcony, gym and pool.', 'apartment', 'sale', 3, 2, 12500000, 'Ngong Rd, Kilimani', 'kilimani', '["gym","swimming pool","parking","elevator","generator"]', '+254700200003', 1, 'available'),

  ('prop_re_08', 'ten_realestate_01', 'Commercial Space in Westlands', 'Ground floor commercial unit. Open plan, suitable for office or retail. 200 sqm.', 'commercial', 'rent', 0, 1, 150000, 'Waiyaki Way, Westlands', 'westlands', '["parking","elevator","fiber internet","generator"]', '+254700200003', 0, 'reserved');

-- ===========================================================================
-- Seed Data — Kijani Properties Units
-- ===========================================================================

INSERT OR IGNORE INTO tenant_units (id, tenant_id, unit_number, customer_id, monthly_rent, security_deposit, lease_start, lease_end, reminder_day, status) VALUES
  ('unit_kj_a1', 'ten_landlord_01', 'A1', NULL, 25000, 25000, '2025-07-01', '2026-06-30', 1, 'active'),
  ('unit_kj_a2', 'ten_landlord_01', 'A2', NULL, 25000, 25000, NULL, NULL, 1, 'vacant'),
  ('unit_kj_b1', 'ten_landlord_01', 'B1', NULL, 30000, 30000, NULL, NULL, 1, 'vacant'),
  ('unit_kj_b2', 'ten_landlord_01', 'B2', NULL, 30000, 30000, NULL, NULL, 5, 'vacant'),
  ('unit_kj_c1', 'ten_landlord_01', 'C1', NULL, 18000, 18000, '2025-01-15', '2026-01-14', 15, 'active'),
  ('unit_kj_c2', 'ten_landlord_01', 'C2', NULL, 18000, 18000, NULL, NULL, 1, 'vacant');

-- ===========================================================================
-- Seed Data — FAQ Entries for Nyumba Realtors
-- ===========================================================================

INSERT OR IGNORE INTO faq_entries (id, tenant_id, question, answer) VALUES
  ('faq_re_01', 'ten_realestate_01', 'What areas do you cover?', 'We cover properties in Kilimani, Westlands, Karen, Lavington, Kileleshwa, Hurlingham, and surrounding areas in Nairobi.'),
  ('faq_re_02', 'ten_realestate_01', 'How much is the viewing fee?', 'Viewing fee is KES 500 per property, refundable if you sign a lease within 7 days.'),
  ('faq_re_03', 'ten_realestate_01', 'What documents do I need to rent?', 'You will need a copy of your national ID or passport, one month''s rent as deposit, and a completed application form.'),
  ('faq_re_04', 'ten_realestate_01', 'Do you accept M-Pesa?', 'Yes! We accept M-Pesa payments for viewing fees, deposits, and rent. You will receive an STK push on your phone.'),
  ('faq_re_05', 'ten_realestate_01', 'Can I schedule a viewing on weekends?', 'Viewings are available Monday to Saturday, 9am to 5pm. Sunday viewings by special arrangement.');

-- ===========================================================================
-- Seed Data — FAQ Entries for Kijani Properties
-- ===========================================================================

INSERT OR IGNORE INTO faq_entries (id, tenant_id, question, answer) VALUES
  ('faq_ll_01', 'ten_landlord_01', 'When is rent due?', 'Rent is due on the 1st of every month. Late fees apply after the 5th.'),
  ('faq_ll_02', 'ten_landlord_01', 'How do I pay rent?', 'Pay via M-Pesa to Paybill 174379, Account: your unit number (e.g., A1). You will get a receipt via WhatsApp/Telegram.'),
  ('faq_ll_03', 'ten_landlord_01', 'How do I report a maintenance issue?', 'Just describe the problem in chat. Include your unit number and the issue. Our team will respond within 24 hours for non-emergency issues.'),
  ('faq_ll_04', 'ten_landlord_01', 'What is the notice period for vacating?', 'You must give a minimum of 30 days written notice before vacating.'),
  ('faq_ll_05', 'ten_landlord_01', 'Are pets allowed?', 'Small pets are allowed in select units with a pet deposit of KES 5,000. Please confirm with management before moving in with a pet.');
