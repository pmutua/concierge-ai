-- =============================================================================
-- Concierge AI — Hotel Demo Seed Data
-- =============================================================================
-- Seeds realistic hotel data for Savanna Hotel (ten_hotel_01):
--   - Customers (guests who messaged)
--   - Conversations (guest interactions)
--   - Messages (conversation content)
--   - Payment intents (M-Pesa deposits)
--   - Leads (qualified prospects)
--   - Conversation metrics (response time tracking)
--   - KB documents (hotel policies)
--   - FAQ entries (common guest questions)
--   - Active workflows (booking in progress)
--   - Audit log entries (recent activity)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Customers (hotel guests who contacted via various channels)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO customers (id, tenant_id, phone, name, channel, conversation_count, total_paid, created_at) VALUES
  ('cust_001', 'ten_hotel_01', '+254712345001', 'Alice Wanjiku', 'whatsapp', 3, 17000, '2026-04-15 08:30:00'),
  ('cust_002', 'ten_hotel_01', '+254712345002', 'Brian Otieno', 'telegram', 2, 8500, '2026-04-18 14:20:00'),
  ('cust_003', 'ten_hotel_01', '+254712345003', 'Carol Muthoni', 'web', 1, 0, '2026-04-22 22:45:00'),
  ('cust_004', 'ten_hotel_01', '+254712345004', 'David Kipchoge', 'whatsapp', 4, 34000, '2026-04-10 09:00:00'),
  ('cust_005', 'ten_hotel_01', '+254712345005', 'Esther Akinyi', 'telegram', 1, 4500, '2026-04-25 16:30:00'),
  ('cust_006', 'ten_hotel_01', '+254712345006', 'Francis Mwangi', 'whatsapp', 2, 12500, '2026-04-20 11:15:00'),
  ('cust_007', 'ten_hotel_01', '+254712345007', 'Grace Njeri', 'web', 1, 0, '2026-04-28 23:10:00'),
  ('cust_008', 'ten_hotel_01', '+254712345008', 'Hassan Omar', 'telegram', 3, 25500, '2026-04-12 07:45:00'),
  ('cust_009', 'ten_hotel_01', '+254712345009', 'Irene Chebet', 'whatsapp', 1, 8500, '2026-04-30 19:00:00'),
  ('cust_010', 'ten_hotel_01', '+254712345010', 'James Oduor', 'web', 2, 13000, '2026-04-27 10:30:00');

-- ---------------------------------------------------------------------------
-- 2. Conversations
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO conversations (id, tenant_id, customer_id, channel, status, last_message, message_count, flow_state, created_at, updated_at) VALUES
  ('conv_001', 'ten_hotel_01', 'cust_001', 'whatsapp', 'resolved', 'Asante! Room confirmed. See you Friday.', 8, 'booking_confirmed', '2026-04-15 08:30:00', '2026-04-15 08:42:00'),
  ('conv_002', 'ten_hotel_01', 'cust_002', 'telegram', 'resolved', 'Your receipt has been sent. Karibu!', 6, 'payment_complete', '2026-04-18 14:20:00', '2026-04-18 14:35:00'),
  ('conv_003', 'ten_hotel_01', 'cust_003', 'web', 'active', 'Nataka room ya watu wawili na breakfast', 3, 'presenting_options', '2026-04-22 22:45:00', '2026-04-22 22:48:00'),
  ('conv_004', 'ten_hotel_01', 'cust_004', 'whatsapp', 'resolved', 'Checkout done. Kwaheri and safe travels!', 12, 'checkout_complete', '2026-04-28 06:00:00', '2026-04-28 10:15:00'),
  ('conv_005', 'ten_hotel_01', 'cust_005', 'telegram', 'resolved', 'Standard room booked for tonight. M-Pesa receipt sent.', 5, 'booking_confirmed', '2026-04-25 16:30:00', '2026-04-25 16:38:00'),
  ('conv_006', 'ten_hotel_01', 'cust_006', 'whatsapp', 'escalated', 'Let me connect you to our manager for the group booking.', 7, 'escalated_to_human', '2026-04-20 11:15:00', '2026-04-20 11:30:00'),
  ('conv_007', 'ten_hotel_01', 'cust_007', 'web', 'active', 'What time is checkout?', 2, 'answering_query', '2026-04-28 23:10:00', '2026-04-28 23:11:00'),
  ('conv_008', 'ten_hotel_01', 'cust_008', 'telegram', 'resolved', 'Suite booked for 3 nights. Total: KES 25,500. Receipt sent.', 10, 'booking_confirmed', '2026-04-12 07:45:00', '2026-04-12 08:10:00'),
  ('conv_009', 'ten_hotel_01', 'cust_009', 'whatsapp', 'resolved', 'Deluxe Double confirmed. Check-in at 2pm tomorrow.', 6, 'booking_confirmed', '2026-04-30 19:00:00', '2026-04-30 19:12:00'),
  ('conv_010', 'ten_hotel_01', 'cust_010', 'web', 'resolved', 'Airport shuttle booked. Driver will be at reception at 6am.', 4, 'service_complete', '2026-04-27 10:30:00', '2026-04-27 10:40:00'),
  ('conv_011', 'ten_hotel_01', 'cust_001', 'whatsapp', 'resolved', 'Late checkout arranged until 2pm. KES 1,500 charged.', 4, 'payment_complete', '2026-04-16 09:00:00', '2026-04-16 09:08:00'),
  ('conv_012', 'ten_hotel_01', 'cust_004', 'whatsapp', 'resolved', 'Booking for 2 Deluxe rooms confirmed. Total KES 17,000.', 9, 'booking_confirmed', '2026-04-10 09:00:00', '2026-04-10 09:25:00');

-- ---------------------------------------------------------------------------
-- 3. Messages (sample conversation for conv_001 — full booking flow)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO messages (id, conversation_id, role, content, intent, confidence, created_at) VALUES
  ('msg_001_1', 'conv_001', 'customer', 'Hi, niko na budget ya 8k kwa usiku moja this Friday', 'check_availability', 0.92, '2026-04-15 08:30:00'),
  ('msg_001_2', 'conv_001', 'assistant', 'Karibu Savanna Hotel! 👋 For Friday night within your KES 8,000 budget, I have 3 options:\n\n1. **Standard Single** — KES 4,500/night (en-suite, WiFi)\n2. **Deluxe Double** — KES 8,500/night (king bed, balcony, breakfast)\n3. **Standard Double** — KES 6,500/night (twin beds, garden view)\n\nWhich one catches your eye?', NULL, NULL, '2026-04-15 08:30:02'),
  ('msg_001_3', 'conv_001', 'customer', 'The deluxe double sounds good. Book it', 'make_booking', 0.95, '2026-04-15 08:32:00'),
  ('msg_001_4', 'conv_001', 'assistant', 'Great choice! The Deluxe Double at KES 8,500/night for Friday (April 18). To confirm your booking, I''ll send an M-Pesa payment request for the deposit of KES 4,250. What phone number should I send it to?', NULL, NULL, '2026-04-15 08:32:02'),
  ('msg_001_5', 'conv_001', 'customer', '0712345001', 'pay_deposit', 0.88, '2026-04-15 08:33:00'),
  ('msg_001_6', 'conv_001', 'assistant', '📱 M-Pesa STK push sent to 0712345001. Please enter your PIN to complete the KES 4,250 deposit. I''ll confirm once received.', NULL, NULL, '2026-04-15 08:33:03'),
  ('msg_001_7', 'conv_001', 'system', 'M-Pesa payment confirmed. Ref: SHK4250ALICE01. Amount: KES 4,250.', NULL, NULL, '2026-04-15 08:34:30'),
  ('msg_001_8', 'conv_001', 'assistant', '✅ Payment received! Your Deluxe Double is confirmed for Friday April 18.\n\n📋 Booking Summary:\n- Room: Deluxe Double (king bed, balcony, breakfast)\n- Check-in: Fri Apr 18, 2:00 PM\n- Check-out: Sat Apr 19, 10:00 AM\n- Deposit paid: KES 4,250 (Ref: SHK4250ALICE01)\n- Balance due at check-in: KES 4,250\n\nAsante! See you Friday. 🏨', NULL, NULL, '2026-04-15 08:34:32'),

  -- Sample messages for conv_003 (active — guest browsing at midnight)
  ('msg_003_1', 'conv_003', 'customer', 'Hi, do you have rooms available this weekend?', 'check_availability', 0.90, '2026-04-22 22:45:00'),
  ('msg_003_2', 'conv_003', 'assistant', 'Karibu! 👋 Yes, we have rooms available this weekend. To find the best match for you — how many guests will be staying?', NULL, NULL, '2026-04-22 22:45:02'),
  ('msg_003_3', 'conv_003', 'customer', 'Nataka room ya watu wawili na breakfast', 'check_availability', 0.87, '2026-04-22 22:48:00'),

  -- Sample messages for conv_007 (FAQ query)
  ('msg_007_1', 'conv_007', 'customer', 'What time is checkout?', 'checkout_query', 0.96, '2026-04-28 23:10:00'),
  ('msg_007_2', 'conv_007', 'assistant', 'Checkout time at Savanna Hotel is 10:00 AM. Late checkout until 2:00 PM can be arranged for KES 1,500 (subject to availability). Would you like to request late checkout?', NULL, NULL, '2026-04-28 23:10:02');

-- ---------------------------------------------------------------------------
-- 4. Payment Intents (completed M-Pesa deposits)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO payment_intents (id, tenant_id, subscriber_id, domain_id, amount, currency, channel, status, description, idempotency_key, mpesa_reference, created_at, updated_at) VALUES
  ('pay_001', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 4250, 'KES', 'mpesa', 'completed', 'Deluxe Double deposit - Alice Wanjiku', 'idem_pay_001', 'SHK4250ALICE01', '2026-04-15 08:34:30', '2026-04-15 08:34:30'),
  ('pay_002', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 8500, 'KES', 'mpesa', 'completed', 'Standard Single full payment - Brian Otieno', 'idem_pay_002', 'SHK8500BRIAN01', '2026-04-18 14:33:00', '2026-04-18 14:33:00'),
  ('pay_003', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 17000, 'KES', 'mpesa', 'completed', '2x Deluxe Double - David Kipchoge group', 'idem_pay_003', 'SHK17000DAVID01', '2026-04-10 09:20:00', '2026-04-10 09:20:00'),
  ('pay_004', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 4500, 'KES', 'mpesa', 'completed', 'Standard Single - Esther Akinyi', 'idem_pay_004', 'SHK4500ESTHER01', '2026-04-25 16:36:00', '2026-04-25 16:36:00'),
  ('pay_005', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 12500, 'KES', 'mpesa', 'completed', 'Suite deposit - Francis Mwangi', 'idem_pay_005', 'SHK12500FRANCIS01', '2026-04-20 11:25:00', '2026-04-20 11:25:00'),
  ('pay_006', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 25500, 'KES', 'mpesa', 'completed', 'Suite 3 nights - Hassan Omar', 'idem_pay_006', 'SHK25500HASSAN01', '2026-04-12 08:05:00', '2026-04-12 08:05:00'),
  ('pay_007', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 8500, 'KES', 'mpesa', 'completed', 'Deluxe Double - Irene Chebet', 'idem_pay_007', 'SHK8500IRENE01', '2026-04-30 19:10:00', '2026-04-30 19:10:00'),
  ('pay_008', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 1500, 'KES', 'mpesa', 'completed', 'Late checkout fee - Alice Wanjiku', 'idem_pay_008', 'SHK1500ALICE02', '2026-04-16 09:06:00', '2026-04-16 09:06:00'),
  ('pay_009', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 3000, 'KES', 'mpesa', 'completed', 'Airport shuttle - James Oduor', 'idem_pay_009', 'SHK3000JAMES01', '2026-04-27 10:38:00', '2026-04-27 10:38:00'),
  ('pay_010', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 8500, 'KES', 'mpesa', 'pending', 'Deluxe Double deposit - Carol Muthoni (awaiting PIN)', 'idem_pay_010', NULL, '2026-04-22 22:50:00', '2026-04-22 22:50:00'),
  -- Today's payments (for dashboard "today" metrics)
  ('pay_011', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 6500, 'KES', 'mpesa', 'completed', 'Standard Double - walk-in guest', 'idem_pay_011', 'SHK6500TODAY01', '2026-05-01 02:30:00', '2026-05-01 02:30:00'),
  ('pay_012', 'ten_hotel_01', 'sub_hotel_user1', 'hotel', 8500, 'KES', 'mpesa', 'completed', 'Deluxe Double - morning booking', 'idem_pay_012', 'SHK8500TODAY02', '2026-05-01 04:15:00', '2026-05-01 04:15:00');

-- ---------------------------------------------------------------------------
-- 5. Leads (qualified prospects from conversations)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO leads (id, tenant_id, subscriber_id, phone, name, channel, domain_id, stage, score, signals, created_at) VALUES
  ('lead_001', 'ten_hotel_01', 'sub_hotel_user1', '+254712345001', 'Alice Wanjiku', 'whatsapp', 'hotel', 'converted', 18, '{"budget":"8k","group_size":1,"occasion":"business","returning":true}', '2026-04-15 08:30:00'),
  ('lead_002', 'ten_hotel_01', 'sub_hotel_user1', '+254712345002', 'Brian Otieno', 'telegram', 'hotel', 'converted', 14, '{"budget":"5k","group_size":1,"urgency":"same_day"}', '2026-04-18 14:20:00'),
  ('lead_003', 'ten_hotel_01', 'sub_hotel_user1', '+254712345003', 'Carol Muthoni', 'web', 'hotel', 'qualified', 8, '{"budget":"unknown","group_size":2,"breakfast":true}', '2026-04-22 22:45:00'),
  ('lead_004', 'ten_hotel_01', 'sub_hotel_user1', '+254712345004', 'David Kipchoge', 'whatsapp', 'hotel', 'converted', 22, '{"budget":"20k","group_size":4,"occasion":"family","returning":true,"nights":2}', '2026-04-10 09:00:00'),
  ('lead_005', 'ten_hotel_01', 'sub_hotel_user1', '+254712345005', 'Esther Akinyi', 'telegram', 'hotel', 'converted', 12, '{"budget":"5k","group_size":1,"urgency":"tonight"}', '2026-04-25 16:30:00'),
  ('lead_006', 'ten_hotel_01', 'sub_hotel_user1', '+254712345006', 'Francis Mwangi', 'whatsapp', 'hotel', 'contacted', 15, '{"budget":"15k","group_size":8,"occasion":"corporate","escalated":true}', '2026-04-20 11:15:00'),
  ('lead_007', 'ten_hotel_01', 'sub_hotel_user1', '+254712345007', 'Grace Njeri', 'web', 'hotel', 'new', 4, '{"budget":"unknown","group_size":"unknown"}', '2026-04-28 23:10:00'),
  ('lead_008', 'ten_hotel_01', 'sub_hotel_user1', '+254712345008', 'Hassan Omar', 'telegram', 'hotel', 'converted', 20, '{"budget":"10k/night","group_size":2,"occasion":"anniversary","nights":3}', '2026-04-12 07:45:00'),
  ('lead_009', 'ten_hotel_01', 'sub_hotel_user1', '+254712345009', 'Irene Chebet', 'whatsapp', 'hotel', 'converted', 16, '{"budget":"8.5k","group_size":2,"occasion":"weekend_getaway"}', '2026-04-30 19:00:00'),
  ('lead_010', 'ten_hotel_01', 'sub_hotel_user1', '+254712345010', 'James Oduor', 'web', 'hotel', 'converted', 13, '{"budget":"6.5k","group_size":1,"add_on":"shuttle"}', '2026-04-27 10:30:00');

-- ---------------------------------------------------------------------------
-- 6. Conversation Metrics (for analytics dashboard)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO conversation_metrics (id, tenant_id, conversation_id, subscriber_id, domain_id, channel, started_at, ended_at, message_count, auto_resolved, escalated, response_time_ms, first_intent, created_at) VALUES
  ('cm_001', 'ten_hotel_01', 'conv_001', 'sub_hotel_user1', 'hotel', 'whatsapp', '2026-04-15 08:30:00', '2026-04-15 08:42:00', 8, 1, 0, 1800, 'check_availability', '2026-04-15 08:30:00'),
  ('cm_002', 'ten_hotel_01', 'conv_002', 'sub_hotel_user1', 'hotel', 'telegram', '2026-04-18 14:20:00', '2026-04-18 14:35:00', 6, 1, 0, 2100, 'check_availability', '2026-04-18 14:20:00'),
  ('cm_003', 'ten_hotel_01', 'conv_003', 'sub_hotel_user1', 'hotel', 'web', '2026-04-22 22:45:00', NULL, 3, 0, 0, 1500, 'check_availability', '2026-04-22 22:45:00'),
  ('cm_004', 'ten_hotel_01', 'conv_004', 'sub_hotel_user1', 'hotel', 'whatsapp', '2026-04-28 06:00:00', '2026-04-28 10:15:00', 12, 1, 0, 2400, 'check_in_query', '2026-04-28 06:00:00'),
  ('cm_005', 'ten_hotel_01', 'conv_005', 'sub_hotel_user1', 'hotel', 'telegram', '2026-04-25 16:30:00', '2026-04-25 16:38:00', 5, 1, 0, 1600, 'check_availability', '2026-04-25 16:30:00'),
  ('cm_006', 'ten_hotel_01', 'conv_006', 'sub_hotel_user1', 'hotel', 'whatsapp', '2026-04-20 11:15:00', '2026-04-20 11:30:00', 7, 0, 1, 2000, 'make_booking', '2026-04-20 11:15:00'),
  ('cm_007', 'ten_hotel_01', 'conv_007', 'sub_hotel_user1', 'hotel', 'web', '2026-04-28 23:10:00', NULL, 2, 1, 0, 1200, 'checkout_query', '2026-04-28 23:10:00'),
  ('cm_008', 'ten_hotel_01', 'conv_008', 'sub_hotel_user1', 'hotel', 'telegram', '2026-04-12 07:45:00', '2026-04-12 08:10:00', 10, 1, 0, 1900, 'check_availability', '2026-04-12 07:45:00'),
  ('cm_009', 'ten_hotel_01', 'conv_009', 'sub_hotel_user1', 'hotel', 'whatsapp', '2026-04-30 19:00:00', '2026-04-30 19:12:00', 6, 1, 0, 1700, 'make_booking', '2026-04-30 19:00:00'),
  ('cm_010', 'ten_hotel_01', 'conv_010', 'sub_hotel_user1', 'hotel', 'web', '2026-04-27 10:30:00', '2026-04-27 10:40:00', 4, 1, 0, 1400, 'special_request', '2026-04-27 10:30:00'),
  ('cm_011', 'ten_hotel_01', 'conv_011', 'sub_hotel_user1', 'hotel', 'whatsapp', '2026-04-16 09:00:00', '2026-04-16 09:08:00', 4, 1, 0, 1300, 'checkout_query', '2026-04-16 09:00:00'),
  ('cm_012', 'ten_hotel_01', 'conv_012', 'sub_hotel_user1', 'hotel', 'whatsapp', '2026-04-10 09:00:00', '2026-04-10 09:25:00', 9, 1, 0, 2200, 'check_availability', '2026-04-10 09:00:00');

-- ---------------------------------------------------------------------------
-- 7. KB Documents (hotel knowledge base)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO kb_documents (id, tenant_id, filename, mime_type, category, r2_key, row_count, chunk_count, status, created_at) VALUES
  ('kb_001', 'ten_hotel_01', 'room-catalogue.csv', 'text/csv', 'catalog', 'ten_hotel_01/kb/room-catalogue.csv', 12, 4, 'indexed', '2026-04-01 10:00:00'),
  ('kb_002', 'ten_hotel_01', 'hotel-policies.pdf', 'application/pdf', 'reference', 'ten_hotel_01/kb/hotel-policies.pdf', NULL, 8, 'indexed', '2026-04-01 10:05:00'),
  ('kb_003', 'ten_hotel_01', 'amenities-guide.pdf', 'application/pdf', 'reference', 'ten_hotel_01/kb/amenities-guide.pdf', NULL, 5, 'indexed', '2026-04-02 14:00:00'),
  ('kb_004', 'ten_hotel_01', 'pricing-2026.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'inventory', 'ten_hotel_01/kb/pricing-2026.xlsx', 24, 6, 'indexed', '2026-04-05 09:30:00');

-- ---------------------------------------------------------------------------
-- 8. FAQ Entries (common guest questions)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO faq_entries (id, tenant_id, question, answer, usage_count, created_at) VALUES
  ('faq_001', 'ten_hotel_01', 'What time is check-in?', 'Check-in time is 2:00 PM. Early check-in from 12:00 PM is available subject to room availability (no extra charge).', 45, '2026-04-01 10:00:00'),
  ('faq_002', 'ten_hotel_01', 'What time is checkout?', 'Standard checkout is at 10:00 AM. Late checkout until 2:00 PM can be arranged for KES 1,500 (subject to availability).', 38, '2026-04-01 10:00:00'),
  ('faq_003', 'ten_hotel_01', 'Do you have parking?', 'Yes, we have free secure parking for all guests. Capacity: 20 vehicles. No reservation needed.', 22, '2026-04-01 10:00:00'),
  ('faq_004', 'ten_hotel_01', 'Is breakfast included?', 'Breakfast is included with Deluxe and Suite rooms. Standard rooms can add breakfast for KES 800 per person.', 31, '2026-04-01 10:00:00'),
  ('faq_005', 'ten_hotel_01', 'Do you have WiFi?', 'Yes, complimentary high-speed WiFi is available in all rooms and common areas. Password provided at check-in.', 18, '2026-04-01 10:00:00'),
  ('faq_006', 'ten_hotel_01', 'What is your cancellation policy?', 'Free cancellation up to 24 hours before check-in. Cancellations within 24 hours incur a one-night charge. No-shows are charged in full.', 15, '2026-04-01 10:00:00'),
  ('faq_007', 'ten_hotel_01', 'Do you offer airport transfers?', 'Yes! Airport shuttle to/from JKIA is KES 3,000 one-way. Book through the concierge at least 6 hours in advance.', 12, '2026-04-01 10:00:00'),
  ('faq_008', 'ten_hotel_01', 'What rooms do you have?', 'We have 12 rooms: 4 Standard Single (KES 4,500), 4 Deluxe Double (KES 8,500), 2 Standard Double (KES 6,500), and 2 Executive Suites (KES 12,500). All per night.', 52, '2026-04-01 10:00:00');

-- ---------------------------------------------------------------------------
-- 9. Active Workflows (in-progress bookings)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO active_workflows (id, tenant_id, domain_id, subscriber_id, sub_agent_id, status, context, started_at, updated_at) VALUES
  ('wf_001', 'ten_hotel_01', 'hotel', 'sub_hotel_user1', 'hosp.reservations', 'awaiting_input', '{"step":"present_options","guest_phone":"+254712345003","room_type":"double","breakfast":true,"nights":2}', '2026-04-22 22:45:00', '2026-04-22 22:48:00'),
  ('wf_002', 'ten_hotel_01', 'hotel', 'sub_hotel_user1', 'hosp.reservations', 'completed', '{"step":"confirmed","guest_phone":"+254712345009","room":"deluxe_double","amount":8500,"ref":"SHK8500IRENE01"}', '2026-04-30 19:00:00', '2026-04-30 19:12:00'),
  ('wf_003', 'ten_hotel_01', 'hotel', 'sub_hotel_user1', 'hosp.guest-services', 'completed', '{"step":"shuttle_booked","guest_phone":"+254712345010","pickup_time":"06:00","destination":"JKIA"}', '2026-04-27 10:30:00', '2026-04-27 10:40:00');

-- ---------------------------------------------------------------------------
-- 10. Audit Log (recent activity for dashboard feed)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata, created_at) VALUES
  ('aud_001', 'ten_hotel_01', 'agent', 'concierge', 'payment:collected', 'payment_intent', 'pay_001', '{"amount":4250,"currency":"KES","guest":"Alice Wanjiku","ref":"SHK4250ALICE01"}', '2026-04-15 08:34:30'),
  ('aud_002', 'ten_hotel_01', 'agent', 'concierge', 'workflow:completed', 'booking', 'wf_002', '{"room":"Deluxe Double","guest":"Irene Chebet","nights":1}', '2026-04-30 19:12:00'),
  ('aud_003', 'ten_hotel_01', 'agent', 'concierge', 'payment:collected', 'payment_intent', 'pay_006', '{"amount":25500,"currency":"KES","guest":"Hassan Omar","ref":"SHK25500HASSAN01"}', '2026-04-12 08:05:00'),
  ('aud_004', 'ten_hotel_01', 'agent', 'concierge', 'subscriber:onboarded', 'customer', 'cust_003', '{"phone":"+254712345003","channel":"web","name":"Carol Muthoni"}', '2026-04-22 22:45:00'),
  ('aud_005', 'ten_hotel_01', 'agent', 'concierge', 'agent:escalation', 'conversation', 'conv_006', '{"reason":"group_booking_8pax","guest":"Francis Mwangi"}', '2026-04-20 11:30:00'),
  ('aud_006', 'ten_hotel_01', 'agent', 'concierge', 'payment:collected', 'payment_intent', 'pay_011', '{"amount":6500,"currency":"KES","guest":"Walk-in","ref":"SHK6500TODAY01"}', '2026-05-01 02:30:00'),
  ('aud_007', 'ten_hotel_01', 'agent', 'concierge', 'payment:collected', 'payment_intent', 'pay_012', '{"amount":8500,"currency":"KES","guest":"Morning booking","ref":"SHK8500TODAY02"}', '2026-05-01 04:15:00'),
  ('aud_008', 'ten_hotel_01', 'agent', 'concierge', 'workflow:started', 'booking', 'wf_001', '{"guest":"Carol Muthoni","intent":"check_availability","channel":"web"}', '2026-04-22 22:45:00'),
  ('aud_009', 'ten_hotel_01', 'agent', 'concierge', 'payment:collected', 'payment_intent', 'pay_009', '{"amount":3000,"currency":"KES","guest":"James Oduor","service":"airport_shuttle"}', '2026-04-27 10:38:00'),
  ('aud_010', 'ten_hotel_01', 'system', 'cron', 'workflow:completed', 'reconciliation', 'recon_001', '{"matched":9,"unmatched":0,"period":"2026-04-30"}', '2026-04-30 23:05:00');
