-- +goose Up
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_data bytea,
  ADD COLUMN IF NOT EXISTS avatar_mime text,
  ADD COLUMN IF NOT EXISTS avatar_updated_at timestamptz;

-- +goose Down
ALTER TABLE users
  DROP COLUMN IF EXISTS avatar_updated_at,
  DROP COLUMN IF EXISTS avatar_mime,
  DROP COLUMN IF EXISTS avatar_data;
