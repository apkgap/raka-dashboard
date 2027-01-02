-- +goose Up
CREATE TABLE IF NOT EXISTS calendar_reminders (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title         TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    recurrence    TEXT NOT NULL CHECK (recurrence IN ('month_end', 'month_start', 'every_n_days', 'monthly_day')),
    interval_days INT NOT NULL DEFAULT 3 CHECK (interval_days >= 1 AND interval_days <= 365),
    day_of_month  INT NOT NULL DEFAULT 1 CHECK (day_of_month >= 1 AND day_of_month <= 31),
    start_date    DATE NOT NULL DEFAULT CURRENT_DATE,
    lead_days     INT NOT NULL DEFAULT 3 CHECK (lead_days >= 0 AND lead_days <= 31),
    note          TEXT NOT NULL DEFAULT '',
    enabled       BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calendar_reminders_user
    ON calendar_reminders (user_id, id DESC);

-- +goose Down
DROP TABLE IF EXISTS calendar_reminders;
