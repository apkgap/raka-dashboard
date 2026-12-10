-- +goose Up
-- Seed the condition dimensions with the values that actually occur in
-- sales_report_fb_chats.xlsx. Labels match the workbook text so an imported row
-- reads the same in the app as it does in the file.

INSERT INTO genders (code, label_th, sort_rank) VALUES
    ('M', 'ชาย', 0),
    ('F', 'หญิง', 1),
    ('U', 'ไม่ระบุ', 2)
ON CONFLICT (code) DO NOTHING;

INSERT INTO price_grades
    (code, label_th, description, rounds_min, rounds_max, typical_discount_satang, min_margin_pct, severity)
VALUES
    ('A', 'ไม่ต่อเลย (ราคาเต็ม)', 'จ่ายตามราคาที่ตั้งไว้ ไม่ขอส่วนลด', 0, 0, 0, 25.00, 0),
    ('B', 'ต่อนิดเดียว (ขอถ้วน/20-50)', 'ขอปัดเศษหรือลดไม่เกิน 50 บาท', 1, 1, 3500, 20.00, 1),
    ('C', 'ต่อพอดี (ลด 50-100)', 'ต่อรองหนึ่งถึงสองรอบ จบในกรอบที่ให้ได้', 2, 2, 7500, 15.00, 2),
    ('D', 'ต่อเก่ง (ต่อ 3-4 รอบ)', 'ต่อหลายรอบ ต้องเจรจาหลายครั้งกว่าจะจบ', 3, 4, 12000, 10.00, 3),
    ('E', 'ต่อหนักมาก (5+ รอบ/ขอราคาทุน)', 'ต่อตั้งแต่ต้นจนถึงราคาทุน กด margin จนสุด', 5, 99, 20000, 8.00, 4),
    ('F', 'ต่อปั่นประสาท (ไม่ซื้อจริง)', 'ต่อเพื่อกดราคา/กดเวลา ไม่ได้ตั้งใจซื้อ', NULL, NULL, NULL, 0.00, 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO urgency_grades (code, label_th, description, sla_hours, severity) VALUES
    ('A', 'ใจเย็นมาก (รอพรี/ผ่อนได้)', 'รอของพรีออเดอร์หรือผ่อนชำระได้', 336, 0),
    ('B', 'ใจเย็น (รอพัสดุปกติ)', 'รอรอบส่งปกติได้ ไม่ต้องตาม', 120, 1),
    ('C', 'ปานกลาง (ถามรอบส่งบ้าง)', 'ถามกำหนดส่งเป็นระยะ', 72, 2),
    ('D', 'ค่อนข้างใจร้อน (เน้นส่งแมส)', 'อยากได้เร็ว มักเลือกส่งแมส', 48, 3),
    ('E', 'ใจร้อนมาก (เร่งส่ง/ตามถี่)', 'ทวงสถานะบ่อย ต้องแจ้งความคืบหน้า', 24, 4),
    ('F', 'รอไม่ได้เลย (เร่งสุดๆ)', 'ต้องได้วันนี้หรือพรุ่งนี้', 12, 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO talk_grades (code, label_th, description, risk_level, requires_prepayment, severity) VALUES
    ('A', 'ดีมาก (โอนไว/ไม่เรื่องมาก)', 'จบไว จ่ายไว ไม่จุกจิก', 'none', false, 0),
    ('B', 'ดี (คุยง่ายปกติ)', 'คุยง่ายตามปกติ', 'none', false, 1),
    ('C', 'ปานกลาง (ถามเยอะ/ต่อหนัก)', 'ถามรายละเอียดเยอะ ต้องใช้เวลา', 'watch', false, 2),
    ('D', 'ยาก (จุกจิก/เลื่อน/เปลี่ยนใจ)', 'เลื่อนนัดหรือเปลี่ยนใจบ่อย ต้องยืนยันซ้ำ', 'watch', true, 3),
    ('E', 'แย่ (เท/บิด/ยกเลิกหลังจอง)', 'ยกเลิกหลังจองหรือหลังโอน', 'block', true, 4),
    ('F', 'แย่มาก (Toxic/ปั่น/บล็อก)', 'ก้าวร้าว ป่วนแชท หรือถึงขั้นบล็อก', 'block', true, 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO customer_types (code, label_th, is_reseller, is_repeat, sort_rank) VALUES
    ('casual', 'ขาจร (ซื้อครั้งเดียว)', false, false, 0),
    ('repeat', 'ขาประจำ (ซื้อซ้ำ)', false, true, 1),
    ('reseller', 'พ่อค้า/รีเซล', true, false, 2),
    ('inquiry', 'สอบถาม/ยังไม่ปิด', false, false, 3)
ON CONFLICT (code) DO NOTHING;

INSERT INTO relationship_types (code, label_th, sort_rank) VALUES
    ('new', 'ลูกค้าใหม่', 0),
    ('repeat', 'ลูกค้าซื้อซ้ำ', 1),
    ('acquaintance', 'คนรู้จัก/แนะนำมา', 2),
    ('friend', 'เพื่อน', 3),
    ('reseller', 'รีเซล/ตัวแทน', 4),
    ('middle_admin', 'แอดมินกลุ่มกลาง', 5),
    ('family', 'ครอบครัว', 6)
ON CONFLICT (code) DO NOTHING;

INSERT INTO delivery_channels (code, label_th, needs_tracking, sort_rank) VALUES
    ('parcel', 'พัสดุ (EMS/Flash/SPX)', true, 0),
    ('mess', 'แมส (Lalamove/Bolt)', false, 1),
    ('pickup', 'นัดรับ (เวสต์เกต/บางใหญ่)', false, 2),
    ('admin_group', 'กลางแอดมินกลุ่ม', false, 3),
    ('own_delivery', 'ไปส่งเอง', false, 4),
    ('raka', 'ส่งโดย Raka', true, 5),
    ('other', 'อื่นๆ', false, 6)
ON CONFLICT (code) DO NOTHING;

INSERT INTO payment_methods (code, label_th, kind, sort_rank) VALUES
    ('scb', 'SCB', 'bank', 0),
    ('kbank', 'KBank', 'bank', 1),
    ('krungsri', 'Krungsri', 'bank', 2),
    ('transfer', 'โอนเงิน', 'bank', 3),
    ('slip', 'ตามสลิป', 'other', 4),
    ('cash', 'เงินสด', 'cash', 5),
    ('deposit', 'มัดจำ', 'deposit', 6),
    ('admin_group', 'กลางแอดมินกลุ่ม', 'admin', 7),
    ('other', 'อื่นๆ', 'other', 8)
ON CONFLICT (code) DO NOTHING;

INSERT INTO sales_sources (code, label_th, sort_rank) VALUES
    ('e2ee', 'แชทเข้ารหัส (E2EE)', 0),
    ('raka_sales_record', 'ระบบ Raka (sales_record)', 1),
    ('raka_preorder', 'ระบบ Raka (preorder)', 2),
    ('fb_chat', 'แชทปกติ', 3),
    ('fb_group', 'กลุ่มกลาง', 4),
    ('user_reported', 'ผู้ใช้แจ้งยอดโอน', 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO disposition_types (code, label_th, is_negative, sort_rank) VALUES
    ('refund', 'คืนเงิน / ยกเลิก', true, 0),
    ('partial_cancel', 'ยกเลิกบางส่วน', true, 1),
    ('deposit_unclear', 'มัดจำ / ไม่ชัดเจน', true, 2),
    ('out_of_stock', 'ของหมดก่อนโอน', true, 3),
    ('unpaid', 'ยังไม่โอน / ไม่ปิด', true, 4),
    ('inquiry', 'สอบถาม / ของหมด', true, 5),
    ('bargain_failed', 'ต่อราคาไม่จบ', true, 6),
    ('blocked', 'โต้เถียง / บล็อก', true, 7),
    ('forward_group', 'ส่งต่อกลางกลุ่ม / ของเพื่อน', false, 8),
    ('seller_as_buyer', 'ผู้ขายเป็นฝ่ายซื้อ', false, 9),
    ('used_goods', 'ลูกค้าขายของมือสอง', false, 10),
    ('admin_chat', 'แอดมินกลาง', false, 11),
    ('personal_chat', 'แชทส่วนตัว / เพื่อน', false, 12)
ON CONFLICT (code) DO NOTHING;

-- +goose Down
DELETE FROM disposition_types;
DELETE FROM sales_sources;
DELETE FROM payment_methods;
DELETE FROM delivery_channels;
DELETE FROM relationship_types;
DELETE FROM customer_types;
DELETE FROM talk_grades;
DELETE FROM urgency_grades;
DELETE FROM price_grades;
DELETE FROM genders;