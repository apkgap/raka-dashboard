import { apiFetch, ensureCsrf } from "./client";

export type CalendarEvent = {
  id: number;
  category:
    | "china"
    | "thai"
    | "business"
    | "note"
    | "installment"
    | "shipment"
    | "reminder";
  title: string;
  start: string;
  end: string;
  detail: string;
  source: string;
  status: string;
  clock: string;
  href?: string;
};

export type CalendarReminder = {
  id: number;
  title: string;
  recurrence:
    | "month_end"
    | "month_start"
    | "month_end_and_start"
    | "every_n_days"
    | "monthly_day";
  interval_days: number;
  day_of_month: number;
  start_date: string;
  lead_days: number;
  note: string;
  enabled: boolean;
};
export function getCalendar(year: number, signal: AbortSignal) {
  return apiFetch<CalendarEvent[]>("/calendar?year=" + year, {
    signal,
    cache: "no-store",
  });
}
export async function changeNote(
  id: number | null,
  note?: { date: string; clock: string; body: string },
) {
  await ensureCsrf();
  return apiFetch<void>("/calendar/notes" + (id ? "/" + id : ""), {
    method: note ? (id ? "PATCH" : "POST") : "DELETE",
    body: note ? JSON.stringify(note) : undefined,
  });
}

export async function createHoliday(input: {
  category: "thai" | "business" | "china";
  title: string;
  start_date: string;
  end_date: string;
  status: string;
  detail: string;
}) {
  await ensureCsrf();
  return apiFetch<{ id: number }>("/calendar/holidays", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteHoliday(id: number) {
  await ensureCsrf();
  return apiFetch<void>("/calendar/holidays/" + id, {
    method: "DELETE",
  });
}

export async function listReminders() {
  return apiFetch<{ reminders: CalendarReminder[] }>("/calendar/reminders", {
    cache: "no-store",
  });
}

export async function createReminder(
  input: Omit<CalendarReminder, "id" | "enabled">,
) {
  await ensureCsrf();
  return apiFetch<CalendarReminder>("/calendar/reminders", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateReminder(
  id: number,
  input: Omit<CalendarReminder, "id" | "enabled">,
) {
  await ensureCsrf();
  return apiFetch<CalendarReminder>("/calendar/reminders/" + id, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteReminder(id: number) {
  await ensureCsrf();
  return apiFetch<void>("/calendar/reminders/" + id, {
    method: "DELETE",
  });
}
