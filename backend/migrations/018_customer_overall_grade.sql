-- +goose Up
-- Combined overall customer grade computed from the 3 existing grades
-- (price_grade 45%, talk_grade 35%, urgency_grade 20%).
-- Stored separately on customers so the original 3 columns remain intact.

ALTER TABLE customers
    ADD COLUMN overall_grade text,
    ADD COLUMN overall_score numeric(4,2),
    ADD COLUMN overall_note text;

ALTER TABLE customers
    ADD CONSTRAINT customers_overall_grade_check
        CHECK (overall_grade IS NULL OR overall_grade IN ('A', 'B', 'C', 'D', 'E', 'F')),
    ADD CONSTRAINT customers_overall_score_check
        CHECK (overall_score IS NULL OR (overall_score >= 0 AND overall_score <= 5));

COMMENT ON COLUMN customers.overall_grade IS
    'Combined customer grade (A-F) weighted from price 45%, talk 35%, urgency 20%.';
COMMENT ON COLUMN customers.overall_score IS
    'Weighted overall score (0.00-5.00) where A=5, B=4, C=3, D=2, E=1, F=0.';
COMMENT ON COLUMN customers.overall_note IS
    'Plain Thai explanation of how overall_grade was computed from the 3 grades.';

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION grade_code_to_score(p_code text)
RETURNS numeric AS $$
BEGIN
    RETURN CASE upper(btrim(COALESCE(p_code, '')))
        WHEN 'A' THEN 5
        WHEN 'B' THEN 4
        WHEN 'C' THEN 3
        WHEN 'D' THEN 2
        WHEN 'E' THEN 1
        WHEN 'F' THEN 0
        ELSE NULL
    END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION compute_customer_overall_grade()
RETURNS trigger AS $$
DECLARE
    v_price_code   text;
    v_talk_code    text;
    v_urgency_code text;
    v_price_score  numeric;
    v_talk_score   numeric;
    v_urgency_score numeric;
    v_w_sum        numeric := 0;
    v_v_sum        numeric := 0;
    v_score        numeric;
    v_parts        text[] := ARRAY[]::text[];
BEGIN
    IF NEW.price_grade_id IS NOT NULL THEN
        SELECT code INTO v_price_code FROM price_grades WHERE id = NEW.price_grade_id;
        v_price_score := grade_code_to_score(v_price_code);
        IF v_price_score IS NOT NULL THEN
            v_w_sum := v_w_sum + 0.45;
            v_v_sum := v_v_sum + (v_price_score * 0.45);
            v_parts := array_append(v_parts, format('การต่อรอง 45%% (%s)', v_price_code));
        END IF;
    END IF;

    IF NEW.talk_grade_id IS NOT NULL THEN
        SELECT code INTO v_talk_code FROM talk_grades WHERE id = NEW.talk_grade_id;
        v_talk_score := grade_code_to_score(v_talk_code);
        IF v_talk_score IS NOT NULL THEN
            v_w_sum := v_w_sum + 0.35;
            v_v_sum := v_v_sum + (v_talk_score * 0.35);
            v_parts := array_append(v_parts, format('การคุย 35%% (%s)', v_talk_code));
        END IF;
    END IF;

    IF NEW.urgency_grade_id IS NOT NULL THEN
        SELECT code INTO v_urgency_code FROM urgency_grades WHERE id = NEW.urgency_grade_id;
        v_urgency_score := grade_code_to_score(v_urgency_code);
        IF v_urgency_score IS NOT NULL THEN
            v_w_sum := v_w_sum + 0.20;
            v_v_sum := v_v_sum + (v_urgency_score * 0.20);
            v_parts := array_append(v_parts, format('ความด่วน 20%% (%s)', v_urgency_code));
        END IF;
    END IF;

    IF v_w_sum = 0 THEN
        NEW.overall_grade := NULL;
        NEW.overall_score := NULL;
        NEW.overall_note  := NULL;
        RETURN NEW;
    END IF;

    v_score := round(v_v_sum / v_w_sum, 2);
    NEW.overall_score := v_score;
    NEW.overall_grade := CASE
        WHEN v_score >= 4.30 THEN 'A'
        WHEN v_score >= 3.40 THEN 'B'
        WHEN v_score >= 2.50 THEN 'C'
        WHEN v_score >= 1.60 THEN 'D'
        WHEN v_score >= 0.80 THEN 'E'
        ELSE 'F'
    END;
    NEW.overall_note := format(
        'คำนวณจาก %s = %s/5 (เกรด %s)',
        array_to_string(v_parts, ' · '),
        to_char(v_score, 'FM990.00'),
        NEW.overall_grade
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

DROP TRIGGER IF EXISTS trg_customers_overall_grade ON customers;
CREATE TRIGGER trg_customers_overall_grade
    BEFORE INSERT OR UPDATE OF price_grade_id, talk_grade_id, urgency_grade_id
    ON customers
    FOR EACH ROW
    EXECUTE FUNCTION compute_customer_overall_grade();

-- Backfill all existing customers
UPDATE customers
   SET price_grade_id = price_grade_id
 WHERE price_grade_id IS NOT NULL
    OR talk_grade_id IS NOT NULL
    OR urgency_grade_id IS NOT NULL;

-- +goose Down
DROP TRIGGER IF EXISTS trg_customers_overall_grade ON customers;
DROP FUNCTION IF EXISTS compute_customer_overall_grade();
DROP FUNCTION IF EXISTS grade_code_to_score(text);
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_overall_score_check;
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_overall_grade_check;
ALTER TABLE customers DROP COLUMN IF EXISTS overall_note;
ALTER TABLE customers DROP COLUMN IF EXISTS overall_score;
ALTER TABLE customers DROP COLUMN IF EXISTS overall_grade;
