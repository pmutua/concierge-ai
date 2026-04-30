-- =============================================================================
-- Concierge AI MAP — Seed Test Tenants & Data (D1)
-- =============================================================================
-- Creates 5 test tenants (one per domain), test subscribers, and ensures
-- all 5 domain IDs exist in domain_registry.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Domain Registry — ensure all 5 canonical domain IDs exist
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO domain_registry (id, name, description, skill_packs, default_sub_agents, min_plan) VALUES
  ('hotel', 'Hotel & Short-Stay', 'Hotel bookings, guest services, POS', '["langopay-payment","booking-engine"]', '["hosp.onboarding","hosp.reservations","hosp.guest-services","hosp.billing"]', 'starter'),
  ('clinic', 'Clinic & Healthcare', 'Patient management, appointments, billing', '["langopay-payment","sms-reminder","appointment-scheduler"]', '["health.onboarding","health.appointments","health.billing","health.records"]', 'growth'),
  ('real_estate', 'Real Estate', 'Property listings, viewings, agent management', '["langopay-payment","document-generation","sms-reminder"]', '["re.onboarding","re.listings","re.viewings","re.offers"]', 'starter'),
  ('landlord', 'Property Manager', 'Rent collection, tenant onboarding, maintenance', '["langopay-payment","document-generation","sms-reminder"]', '["ll.onboarding","ll.rent-collection","ll.maintenance","ll.statements"]', 'starter'),
  ('retail', 'Retail', 'Inventory, orders, customer loyalty, POS', '["langopay-payment","inventory-tracker"]', '["ret.onboarding","ret.orders","ret.loyalty","ret.billing"]', 'starter');

-- ---------------------------------------------------------------------------
-- 2. Test Tenants — one per domain
-- ---------------------------------------------------------------------------
-- Deep link format: t.me/conciergeSME_bot?start={slug}
-- Slug is auto-derived from name: spaces → hyphens, lowercase
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO tenants (id, name, plan, status, domain_id, admin_email, admin_phone, config) VALUES
  ('ten_hotel_01', 'Savanna Hotel', 'starter', 'active', 'hotel',
   'admin@savannahotel.test', '+254700100001',
   '{"assistantName":"Savanna Concierge","tone":"friendly","language":"en","greeting":"Welcome to Savanna Hotel! Ask about rooms, rates, or make a booking.","mpesaPaybill":"174379"}'),

  ('ten_clinic_01', 'Dawa Clinic', 'growth', 'active', 'clinic',
   'admin@dawaclinic.test', '+254700100002',
   '{"assistantName":"Dawa Health Assistant","tone":"professional","language":"en","greeting":"Welcome to Dawa Clinic. How can we help with your health needs today?"}'),

  ('ten_realestate_01', 'Nyumba Realtors', 'starter', 'active', 'real_estate',
   'admin@nyumbarealtors.test', '+254700100003',
   '{"assistantName":"Nyumba Agent","tone":"friendly","language":"en","greeting":"Welcome to Nyumba Realtors! Looking to buy, sell, or rent property?"}'),

  ('ten_landlord_01', 'Kijani Properties', 'starter', 'active', 'landlord',
   'admin@kijaniproperties.test', '+254700100004',
   '{"assistantName":"Kijani Manager","tone":"friendly","language":"en","greeting":"Welcome to Kijani Properties. I can help with rent, maintenance, and more.","mpesaPaybill":"174379"}'),

  ('ten_retail_01', 'Duka Mart', 'starter', 'active', 'retail',
   'admin@dukamart.test', '+254700100005',
   '{"assistantName":"Duka Assistant","tone":"casual","language":"en","greeting":"Karibu Duka Mart! Browse products, place orders, or check loyalty points."}');

-- ---------------------------------------------------------------------------
-- 3. Test Subscribers — admin + subscriber per tenant
-- ---------------------------------------------------------------------------

-- Hotel
INSERT OR IGNORE INTO subscribers (id, tenant_id, domain_id, phone, name, role, plan_tier, status) VALUES
  ('sub_hotel_admin', 'ten_hotel_01', 'hotel', '+254700200001', 'John Kamau', 'admin', 'starter', 'active'),
  ('sub_hotel_user1', 'ten_hotel_01', 'hotel', '+254700300001', 'Alice Wanjiku', 'subscriber', 'starter', 'active');

-- Clinic
INSERT OR IGNORE INTO subscribers (id, tenant_id, domain_id, phone, name, role, plan_tier, status) VALUES
  ('sub_clinic_admin', 'ten_clinic_01', 'clinic', '+254700200002', 'Dr. Sarah Otieno', 'admin', 'growth', 'active'),
  ('sub_clinic_user1', 'ten_clinic_01', 'clinic', '+254700300002', 'Brian Kipchoge', 'subscriber', 'growth', 'active');

-- Real Estate
INSERT OR IGNORE INTO subscribers (id, tenant_id, domain_id, phone, name, role, plan_tier, status) VALUES
  ('sub_re_admin', 'ten_realestate_01', 'real_estate', '+254700200003', 'Grace Muthoni', 'admin', 'starter', 'active'),
  ('sub_re_user1', 'ten_realestate_01', 'real_estate', '+254700300003', 'Peter Odhiambo', 'subscriber', 'starter', 'active');

-- Landlord
INSERT OR IGNORE INTO subscribers (id, tenant_id, domain_id, phone, name, role, plan_tier, status) VALUES
  ('sub_ll_admin', 'ten_landlord_01', 'landlord', '+254700200004', 'James Mwangi', 'admin', 'starter', 'active'),
  ('sub_ll_user1', 'ten_landlord_01', 'landlord', '+254700300004', 'Faith Akinyi', 'subscriber', 'starter', 'active');

-- Retail
INSERT OR IGNORE INTO subscribers (id, tenant_id, domain_id, phone, name, role, plan_tier, status) VALUES
  ('sub_ret_admin', 'ten_retail_01', 'retail', '+254700200005', 'Mary Njeri', 'admin', 'starter', 'active'),
  ('sub_ret_user1', 'ten_retail_01', 'retail', '+254700300005', 'David Onyango', 'subscriber', 'starter', 'active');

-- ---------------------------------------------------------------------------
-- 4. Tenant Channels — Telegram + Web per tenant
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO tenant_channels (id, tenant_id, channel_type, channel_identifier, domain_id, status, webhook_secret) VALUES
  -- Telegram channels (shared bot, per-tenant sessions)
  ('chan_tg_hotel', 'ten_hotel_01', 'telegram', 'tg:ten_hotel_01', 'hotel', 'active', 'test-secret-hotel'),
  ('chan_tg_clinic', 'ten_clinic_01', 'telegram', 'tg:ten_clinic_01', 'clinic', 'active', 'test-secret-clinic'),
  ('chan_tg_re', 'ten_realestate_01', 'telegram', 'tg:ten_realestate_01', 'real_estate', 'active', 'test-secret-re'),
  ('chan_tg_ll', 'ten_landlord_01', 'telegram', 'tg:ten_landlord_01', 'landlord', 'active', 'test-secret-ll'),
  ('chan_tg_ret', 'ten_retail_01', 'telegram', 'tg:ten_retail_01', 'retail', 'active', 'test-secret-ret'),
  -- Web channels
  ('chan_web_hotel', 'ten_hotel_01', 'web', 'web:ten_hotel_01', 'hotel', 'active', 'test-secret-hotel-web'),
  ('chan_web_clinic', 'ten_clinic_01', 'web', 'web:ten_clinic_01', 'clinic', 'active', 'test-secret-clinic-web'),
  ('chan_web_re', 'ten_realestate_01', 'web', 'web:ten_realestate_01', 'real_estate', 'active', 'test-secret-re-web'),
  ('chan_web_ll', 'ten_landlord_01', 'web', 'web:ten_landlord_01', 'landlord', 'active', 'test-secret-ll-web'),
  ('chan_web_ret', 'ten_retail_01', 'web', 'web:ten_retail_01', 'retail', 'active', 'test-secret-ret-web');
