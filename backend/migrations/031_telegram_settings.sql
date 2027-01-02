-- +goose Up
CREATE TABLE IF NOT EXISTS telegram_settings (
    id            SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled       BOOLEAN NOT NULL DEFAULT true,
    bot_token     TEXT NOT NULL DEFAULT '',
    chat_id       TEXT NOT NULL DEFAULT '',
    digest_hour   SMALLINT NOT NULL DEFAULT 21 CHECK (digest_hour >= 0 AND digest_hour <= 23),
    digest_minute SMALLINT NOT NULL DEFAULT 0 CHECK (digest_minute >= 0 AND digest_minute <= 59),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO telegram_settings (id, enabled, digest_hour, digest_minute)
VALUES (1, true, 21, 0)
ON CONFLICT (id) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS telegram_settings;
