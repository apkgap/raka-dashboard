-- +goose Up
CREATE TABLE IF NOT EXISTS assistant_settings (
  id                  smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled             boolean NOT NULL DEFAULT true,
  model               text NOT NULL DEFAULT 'gemini-2.5-flash',
  api_key             text NOT NULL DEFAULT '',
  system_prompt_extra text NOT NULL DEFAULT '',
  updated_by          bigint REFERENCES users(id) ON DELETE SET NULL,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

INSERT INTO assistant_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS assistant_settings;
