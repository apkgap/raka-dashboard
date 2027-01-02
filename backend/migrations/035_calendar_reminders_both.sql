-- +goose Up
ALTER TABLE calendar_reminders
    DROP CONSTRAINT IF EXISTS calendar_reminders_recurrence_check;

ALTER TABLE calendar_reminders
    ADD CONSTRAINT calendar_reminders_recurrence_check
    CHECK (recurrence IN ('month_end', 'month_start', 'month_end_and_start', 'every_n_days', 'monthly_day'));

-- +goose Down
ALTER TABLE calendar_reminders
    DROP CONSTRAINT IF EXISTS calendar_reminders_recurrence_check;

ALTER TABLE calendar_reminders
    ADD CONSTRAINT calendar_reminders_recurrence_check
    CHECK (recurrence IN ('month_end', 'month_start', 'every_n_days', 'monthly_day'));
