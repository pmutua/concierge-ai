-- =============================================================================
-- Migration 0016: Seed hotel room catalogue with public image URLs
-- =============================================================================
-- Adds room catalogue items for Savanna Hotel demo with stock photos
-- so the Telegram bot can send room images to guests.

INSERT OR IGNORE INTO catalogue_items (id, tenant_id, name, description, price, currency, category, image_r2_key, stock_quantity, sku, status)
VALUES
  ('cat_room_std', 'ten_hotel_01', 'Standard Room', 'Cozy room with queen bed, city view, complimentary WiFi & breakfast. Perfect for solo travellers or couples on a budget.', 5000, 'KES', 'Rooms', 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=800&q=80', 4, 'STD-001', 'active'),
  ('cat_room_dlx', 'ten_hotel_01', 'Deluxe Room', 'Spacious room with king bed, garden view, minibar, work desk & complimentary breakfast. Ideal for business travellers.', 8500, 'KES', 'Rooms', 'https://images.unsplash.com/photo-1590490360182-c33d955c4644?w=800&q=80', 3, 'DLX-001', 'active'),
  ('cat_room_ste', 'ten_hotel_01', 'Executive Suite', 'Premium suite with separate living area, king bed, panoramic view, kitchenette & butler service. Perfect for families or special occasions.', 15000, 'KES', 'Rooms', 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&q=80', 2, 'STE-001', 'active'),
  ('cat_room_twn', 'ten_hotel_01', 'Twin Room', 'Bright room with two single beds, courtyard view & complimentary WiFi. Great for friends or colleagues.', 6000, 'KES', 'Rooms', 'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?w=800&q=80', 3, 'TWN-001', 'active'),
  ('cat_room_prs', 'ten_hotel_01', 'Presidential Suite', 'Our finest accommodation — grand suite with jacuzzi, private balcony, dining area, premium minibar & 24hr room service.', 25000, 'KES', 'Rooms', 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=800&q=80', 1, 'PRS-001', 'active');

-- Add breakfast & amenity add-ons
INSERT OR IGNORE INTO catalogue_items (id, tenant_id, name, description, price, currency, category, image_r2_key, stock_quantity, sku, status)
VALUES
  ('cat_addon_brkf', 'ten_hotel_01', 'Full Breakfast Buffet', 'Start your day with our continental & Kenyan breakfast spread — eggs, sausages, ugali, fruits, fresh juice & Kenyan AA coffee.', 1200, 'KES', 'Add-ons', 'https://images.unsplash.com/photo-1504754524776-8f4f37790ca0?w=800&q=80', NULL, 'BRK-001', 'active'),
  ('cat_addon_pickup', 'ten_hotel_01', 'Airport Transfer (JKIA)', 'Private sedan pickup from Jomo Kenyatta International Airport to hotel. Driver meets you at arrivals.', 3500, 'KES', 'Add-ons', NULL, NULL, 'APT-001', 'active'),
  ('cat_addon_spa', 'ten_hotel_01', 'Spa Package', 'Relaxing 90-minute full body massage at our rooftop spa. Includes steam & sauna access.', 4500, 'KES', 'Add-ons', 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800&q=80', NULL, 'SPA-001', 'active');
