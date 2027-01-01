-- +goose Up
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS created_by_ai BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS created_by_ai BOOLEAN NOT NULL DEFAULT false;

-- +goose Down
ALTER TABLE orders
    DROP COLUMN IF EXISTS created_by_ai;

ALTER TABLE customers
    DROP COLUMN IF EXISTS created_by_ai;
