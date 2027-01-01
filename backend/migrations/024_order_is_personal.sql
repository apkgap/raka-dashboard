-- +goose Up
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS is_personal boolean NOT NULL DEFAULT false;

-- +goose Down
ALTER TABLE orders
  DROP COLUMN IF EXISTS is_personal;
