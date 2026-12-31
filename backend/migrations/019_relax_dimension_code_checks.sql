-- +goose Up
-- Allow custom codes in all customer condition dimension tables from Settings > เงื่อนไขลูกค้า.
-- genders allows any non-empty code.
-- Grade tables keep char(1) to avoid breaking dependent views (e.g. v_customer_360),
-- while relaxing the check from A-F to any single uppercase letter or digit (e.g. S, G, X, 1).

ALTER TABLE genders DROP CONSTRAINT IF EXISTS genders_code_check;
ALTER TABLE genders ADD CONSTRAINT genders_code_check CHECK (btrim(code) <> '');

ALTER TABLE price_grades DROP CONSTRAINT IF EXISTS price_grades_code_check;
ALTER TABLE price_grades ADD CONSTRAINT price_grades_code_check CHECK (btrim(code) ~ '^[A-Z0-9]$');

ALTER TABLE urgency_grades DROP CONSTRAINT IF EXISTS urgency_grades_code_check;
ALTER TABLE urgency_grades ADD CONSTRAINT urgency_grades_code_check CHECK (btrim(code) ~ '^[A-Z0-9]$');

ALTER TABLE talk_grades DROP CONSTRAINT IF EXISTS talk_grades_code_check;
ALTER TABLE talk_grades ADD CONSTRAINT talk_grades_code_check CHECK (btrim(code) ~ '^[A-Z0-9]$');
