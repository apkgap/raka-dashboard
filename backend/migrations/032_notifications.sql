-- +goose Up
CREATE TABLE IF NOT EXISTS notifications (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL CHECK (type IN ('calendar', 'order', 'payment', 'system')),
    severity    TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warn', 'danger')),
    title       TEXT NOT NULL,
    body        TEXT NOT NULL DEFAULT '',
    href        TEXT NOT NULL DEFAULT '',
    dedupe_key  TEXT UNIQUE,
    read_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_unread
    ON notifications (created_at DESC)
    WHERE read_at IS NULL;

-- +goose Down
DROP TABLE IF EXISTS notifications;
