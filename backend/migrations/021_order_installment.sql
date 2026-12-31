-- +goose Up
-- Separate installment plan fields on orders (days / weeks / months).
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS is_installment boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS installment_interval_value integer,
  ADD COLUMN IF NOT EXISTS installment_interval_unit text,
  ADD COLUMN IF NOT EXISTS installment_count integer,
  ADD COLUMN IF NOT EXISTS installment_due_date date;

-- +goose StatementBegin
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_installment_interval_value_check'
  ) THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_installment_interval_value_check
      CHECK (installment_interval_value IS NULL OR installment_interval_value >= 1);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_installment_interval_unit_check'
  ) THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_installment_interval_unit_check
      CHECK (installment_interval_unit IS NULL OR installment_interval_unit = ANY (ARRAY['day'::text, 'week'::text, 'month'::text]));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_installment_count_check'
  ) THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_installment_count_check
      CHECK (installment_count IS NULL OR installment_count >= 1);
  END IF;
END $$;
-- +goose StatementEnd
