-- +goose Up
ALTER TABLE assistant_settings
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'gemini',
  ADD COLUMN IF NOT EXISTS base_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bot_id text NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE assistant_settings
  DROP COLUMN IF EXISTS bot_id,
  DROP COLUMN IF EXISTS base_url,
  DROP COLUMN IF EXISTS provider;
