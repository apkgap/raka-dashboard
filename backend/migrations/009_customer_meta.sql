-- +goose Up
-- Customer meta fields.
--
-- customers already carries the fields every row must have (name, phone, email,
-- social profile, notes, flag). Everything the shop wants to record per customer
-- but does not need as a column goes here instead of into another migration:
-- LINE id, delivery address, province, birthday, how the customer was found,
-- when to contact them, warranty notes.
--
-- customer_meta_fields is the registry: it decides which keys exist, their type,
-- their label, and the allowed options for a select. customer_meta_values holds
-- one row per customer per field, so a missing row means "not answered" and can
-- never be confused with an empty string.

CREATE TABLE customer_meta_fields (
    id          smallserial PRIMARY KEY,
    key         text NOT NULL UNIQUE
                CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$'),
    label_th    text NOT NULL CHECK (btrim(label_th) <> ''),
    data_type   text NOT NULL
                CHECK (data_type IN ('text', 'long_text', 'number', 'date', 'bool', 'select', 'url')),
    options     text[] NOT NULL DEFAULT '{}',
    is_required boolean NOT NULL DEFAULT false,
    is_active   boolean NOT NULL DEFAULT true,
    sort_rank   smallint NOT NULL DEFAULT 0,
    description text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_meta_fields_select_needs_options
        CHECK (data_type <> 'select' OR cardinality(options) > 0),
    CONSTRAINT customer_meta_fields_options_only_for_select
        CHECK (data_type = 'select' OR cardinality(options) = 0)
);

CREATE INDEX idx_customer_meta_fields_active ON customer_meta_fields (is_active, sort_rank);

COMMENT ON TABLE customer_meta_fields IS
    'Per-customer custom fields: the key registry that drives the form and the validation.';
COMMENT ON COLUMN customer_meta_fields.data_type IS
    'select stores its allowed values in options; date stores an ISO date string in the value.';

CREATE TABLE customer_meta_values (
    id          bigserial PRIMARY KEY,
    customer_id bigint NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    field_id    smallint NOT NULL REFERENCES customer_meta_fields(id) ON DELETE RESTRICT,
    value       jsonb NOT NULL,
    updated_by  bigint REFERENCES users(id) ON DELETE SET NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_meta_values_customer_field_key UNIQUE (customer_id, field_id),
    CONSTRAINT customer_meta_values_scalar
        CHECK (jsonb_typeof(value) IN ('string', 'number', 'boolean'))
);

CREATE INDEX idx_customer_meta_values_field ON customer_meta_values (field_id);

COMMENT ON TABLE customer_meta_values IS
    'One row per answered custom field. Deleting the row is how a value is cleared.';

INSERT INTO customer_meta_fields (key, label_th, data_type, options, is_required, sort_rank, description) VALUES
    ('line_id', 'LINE ID', 'text', '{}', false, 0,
     'บัญชี LINE ที่ใช้คุยกับลูกค้า'),
    ('address', 'ที่อยู่จัดส่ง', 'long_text', '{}', false, 1,
     'ที่อยู่เต็มสำหรับส่งของ รวมรหัสไปรษณีย์'),
    ('province', 'จังหวัด', 'text', '{}', false, 2,
     'จังหวัดของผู้รับ ใช้จัดกลุ่มค่าส่ง'),
    ('birthday', 'วันเกิด', 'date', '{}', false, 3,
     'ใช้สำหรับโปรโมชันและรักษาความสัมพันธ์'),
    ('first_contact_on', 'รู้จักครั้งแรกเมื่อ', 'date', '{}', false, 4,
     'วันที่เริ่มคุยกันครั้งแรก ก่อนวันซื้อครั้งแรกได้'),
    ('source_detail', 'ที่มาของลูกค้า', 'text', '{}', false, 5,
     'กลุ่ม/โพสต์/คนแนะนำ เช่น กลุ่มเมาส์มือสอง'),
    ('preferred_contact_time', 'เวลาที่สะดวกคุย', 'select',
     ARRAY['เช้า', 'กลางวัน', 'เย็น', 'ดึก', 'ไม่ระบุ'], false, 6,
     'ใช้ตัดสินใจว่าควรทักไปตอนไหน'),
    ('warranty_note', 'หมายเหตุการรับประกัน', 'long_text', '{}', false, 7,
     'ประกันร้าน/ประกันศูนย์/ของมือสอง ระบุให้ชัดต่อราย')
ON CONFLICT (key) DO NOTHING;

-- +goose Down
DELETE FROM customer_meta_values;
DELETE FROM customer_meta_fields;
DROP TABLE IF EXISTS customer_meta_values;
DROP TABLE IF EXISTS customer_meta_fields;