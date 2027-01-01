import { apiFetch, ensureCsrf } from "./client";

export type CalendarEvent = {
  id: number;
  category: "china" | "thai" | "business" | "note" | "installment";
  title: string;
  start: string;
  end: string;
  detail: string;
  source: string;
  status: string;
  clock: string;
  href?: string;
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
