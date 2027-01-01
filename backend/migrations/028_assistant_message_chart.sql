-- +goose Up
ALTER TABLE assistant_messages
    ADD COLUMN IF NOT EXISTS chart JSONB;

-- +goose Down
ALTER TABLE assistant_messages
    DROP COLUMN IF EXISTS chart;
