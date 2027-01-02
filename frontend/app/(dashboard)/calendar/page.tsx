"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  RiAddLine,
  RiArrowDownSLine,
  RiFilter3Line,
  RiAlarmLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarEventLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEditLine,
  RiExternalLinkLine,
} from "@remixicon/react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import {
  changeNote,
  createHoliday,
  createReminder,
  deleteHoliday,
  deleteReminder,
  getCalendar,
  listReminders,
  updateReminder,
  type CalendarEvent as Event,
  type CalendarReminder,
} from "@/lib/api/calendar";
import {
  categories,
  colors,
  dateKey,
  includesDay,
  key,
  label,
  months,
  period,
  strips,
  weekdays,
  weekRows,
} from "./model";

function todayKey() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(
    new Date(),
  );
}
const years = Array.from({ length: 101 }, (_, i) => 2000 + i);

function FlagIcon({ category }: { category: Event["category"] }) {
  if (category === "china") {
    return (
      <svg
        viewBox="0 0 24 16"
        aria-label="จีน"
        className="h-3 w-[18px] shrink-0 rounded-[2px] shadow-xs ring-1 ring-black/10"
      >
        <rect width="24" height="16" fill="#DE2910" />
        <polygon
          fill="#FFDE00"
          points="5,2.2 5.7,4.3 7.9,4.3 6.1,5.6 6.8,7.7 5,6.4 3.2,7.7 3.9,5.6 2.1,4.3 4.3,4.3"
        />
        <circle cx="9.6" cy="2.6" r="0.65" fill="#FFDE00" />
        <circle cx="11" cy="4.4" r="0.65" fill="#FFDE00" />
        <circle cx="11" cy="6.6" r="0.65" fill="#FFDE00" />
        <circle cx="9.5" cy="8.4" r="0.65" fill="#FFDE00" />
      </svg>
    );
  }
  if (category === "thai" || category === "business") {
    return (
      <svg
        viewBox="0 0 24 16"
        aria-label="ไทย"
        className="h-3 w-[18px] shrink-0 rounded-[2px] shadow-xs ring-1 ring-black/10"
      >
        <rect width="24" height="16" fill="#A51931" />
        <rect y="2.67" width="24" height="10.66" fill="#F4F5F8" />
        <rect y="5.33" width="24" height="5.34" fill="#2D2A4A" />
      </svg>
    );
  }
  return null;
}

function isHolidayCat(cat: Event["category"]): cat is "thai" | "business" | "china" {
  return cat === "china" || cat === "thai" || cat === "business";
}

function tone(e: Event) {
  return e.status === "วันทำงาน"
    ? "bg-muted text-foreground ring-1 ring-inset ring-border"
    : colors[e.category].tone;
}

function addDaysKey(base: string, offset: number): string {
  const [y, m, d] = base.split("-").map(Number);
  return dateKey(y, m - 1, d + offset);
}

export default function CalendarPage() {
  const role = useAuthStore((state) => state.user?.role);
  const canManageHolidays = role === "owner" || role === "admin";

  const [today, setToday] = useState(todayKey);
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [weekStart, setWeekStart] = useState(today);
  const [weekActiveDay, setWeekActiveDay] = useState(today);
  const [cursor, setCursor] = useState(today.slice(0, 7));
  const [year, m] = cursor.split("-").map(Number);
  const month = m - 1;
  const [filterOpen, setFilterOpen] = useState(false);
  const [visible, setVisible] = useState(categories);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, reload] = useState(0);
  const [hover, setHover] = useState("");

  // Day detail centered modal
  const [dayOpen, setDayOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const [noteDate, setNoteDate] = useState("");
  const [body, setBody] = useState("");
  const [clock, setClock] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Add holiday / shop closure centered modal
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [hCategory, setHCategory] = useState<"business" | "thai" | "china">("business");
  const [hTitle, setHTitle] = useState("");
  const [hStart, setHStart] = useState(today);
  const [hEnd, setHEnd] = useState(today);
  const [hStatus, setHStatus] = useState("วันปิดร้าน");
  const [hDetail, setHDetail] = useState("");
  const [hError, setHError] = useState("");
  const [hBusy, setHBusy] = useState(false);

  // Recurring reminders modal (credit card / month-end / month-start / every N days)
  const [remOpen, setRemOpen] = useState(false);
  const [reminders, setReminders] = useState<CalendarReminder[]>([]);
  const [rEditId, setREditId] = useState<number | null>(null);
  const [rTitle, setRTitle] = useState("จ่ายบัตรเครดิต");
  const [rRecurrence, setRRecurrence] =
    useState<CalendarReminder["recurrence"]>("month_end_and_start");
  const [rLeadDays, setRLeadDays] = useState(3);
  const [rInterval, setRInterval] = useState(3);
  const [rDayOfMonth, setRDayOfMonth] = useState(1);
  const [rStartDate, setRStartDate] = useState(today);
  const [rNote, setRNote] = useState("");
  const [rError, setRError] = useState("");
  const [rBusy, setRBusy] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        if (remOpen && !rBusy) setRemOpen(false);
        else if (holidayOpen && !hBusy) setHolidayOpen(false);
        else if (dayOpen && !busy) setDayOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dayOpen, busy, holidayOpen, hBusy, remOpen, rBusy]);

  useEffect(() => {
    if (!remOpen) return;
    void listReminders()
      .then((res) => setReminders(res.reminders ?? []))
      .catch(() => {});
  }, [remOpen]);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setFailed(false);
    getCalendar(year, ac.signal)
      .then((items) => {
        if (!ac.signal.aborted) setEvents(items);
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [year, revision]);

  const first = cursor + "-01";
  const last = dateKey(year, month + 1, 0);
  const list = events.filter(
    (e) => visible.includes(e.category) && e.start <= last && e.end >= first,
  );
  const dayEvents = events.filter(
    (e) => visible.includes(e.category) && includesDay(e, selected),
  );
  const next7Days = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
  const activeWeekItems = events.filter(
    (e) => visible.includes(e.category) && includesDay(e, weekActiveDay),
  );

  function shiftWeek(daysOffset: number) {
    const nextStart = addDaysKey(weekStart, daysOffset);
    setWeekStart(nextStart);
    setWeekActiveDay(nextStart);
    const nextCursor = nextStart.slice(0, 7);
    if (nextCursor.slice(0, 4) !== cursor.slice(0, 4)) {
      setEvents([]);
      setLoading(true);
    }
    setCursor(nextCursor);
  }

  function move(y: number, i: number) {
    const target = dateKey(y, i, 1).slice(0, 7);
    if (target.slice(0, 4) !== cursor.slice(0, 4)) {
      setEvents([]);
      setLoading(true);
    }
    setHover("");
    setCursor(target);
  }
  function reset() {
    setError("");
    setBody("");
    setClock("");
    setEdit(null);
  }
  function open(day: string, focus = false) {
    reset();
    setHover("");
    setSelected(day);
    setNoteDate(day);
    setDayOpen(true);
    if (focus) requestAnimationFrame(() => field.current?.focus());
  }

  async function save(remove?: number) {
    if (!remove && !body.trim()) return;
    setBusy(true);
    setError("");
    try {
      await changeNote(
        remove ?? edit,
        remove ? undefined : { date: noteDate, clock, body: body.trim() },
      );
      reset();
      if (!remove) setSelected(noteDate);
      else setNoteDate(selected);
      reload((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกโน้ตไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!hTitle.trim() || !hStart) {
      setHError("กรุณาระบุชื่อและวันที่เริ่มต้น");
      return;
    }
    setHBusy(true);
    setHError("");
    try {
      await createHoliday({
        category: hCategory,
        title: hTitle.trim(),
        start_date: hStart,
        end_date: hEnd || hStart,
        status: hStatus.trim() || "วันหยุด/ปิดร้าน",
        detail: hDetail.trim(),
      });
      setHolidayOpen(false);
      setHTitle("");
      setHDetail("");
      reload((v) => v + 1);
    } catch (err) {
      setHError(err instanceof Error ? err.message : "บันทึกวันหยุดไม่สำเร็จ");
    } finally {
      setHBusy(false);
    }
  }

  function resetReminderForm() {
    setREditId(null);
    setRTitle("จ่ายบัตรเครดิต");
    setRRecurrence("month_end_and_start");
    setRLeadDays(3);
    setRInterval(3);
    setRDayOfMonth(1);
    setRStartDate(today);
    setRNote("");
    setRError("");
  }

  async function handleSaveReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!rTitle.trim()) {
      setRError("กรุณาระบุชื่อรายการเตือน");
      return;
    }
    setRBusy(true);
    setRError("");
    const payload = {
      title: rTitle.trim(),
      recurrence: rRecurrence,
      interval_days: Math.max(1, Number(rInterval) || 3),
      day_of_month: Math.min(31, Math.max(1, Number(rDayOfMonth) || 1)),
      start_date: rStartDate || today,
      lead_days: Math.min(31, Math.max(0, Number(rLeadDays) || 0)),
      note: rNote.trim(),
    };
    try {
      if (rEditId !== null) {
        const updated = await updateReminder(rEditId, payload);
        setReminders((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
      } else {
        const created = await createReminder(payload);
        setReminders((prev) => [created, ...prev]);
      }
      resetReminderForm();
      reload((v) => v + 1);
    } catch (err) {
      setRError(err instanceof Error ? err.message : "บันทึกรายการเตือนไม่สำเร็จ");
    } finally {
      setRBusy(false);
    }
  }

  async function handleDeleteReminder(id: number) {
    setRBusy(true);
    setRError("");
    try {
      await deleteReminder(id);
      setReminders((prev) => prev.filter((item) => item.id !== id));
      if (rEditId === id) resetReminderForm();
      reload((v) => v + 1);
    } catch (err) {
      setRError(err instanceof Error ? err.message : "ลบรายการเตือนไม่สำเร็จ");
    } finally {
      setRBusy(false);
    }
  }

  async function handleDeleteHoliday(id: number) {
    if (!window.confirm("ต้องการลบรายการวันหยุด/วันปิดร้านนี้หรือไม่?")) return;
    setBusy(true);
    setError("");
    try {
      await deleteHoliday(id);
      reload((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ลบวันหยุดไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  const agenda = (e: Event) => (
    <button
      type="button"
      key={key(e)}
      onClick={() => open(e.start < first ? first : e.start)}
      className="flex w-full items-start gap-2 rounded-md py-2.5 text-left text-sm hover:bg-muted"
    >
      <span className="mt-1 shrink-0">
        {isHolidayCat(e.category) ? (
          <FlagIcon category={e.category} />
        ) : (
          <span
            className={cn(
              "mt-0.5 block size-2.5 rounded-full",
              colors[e.category].dot,
            )}
          />
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">{period(e)}</span>
        <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">
          {e.title}
        </span>
        {(e.category === "business" ||
          e.category === "installment" ||
          e.category === "shipment") &&
          e.status && (
            <span className="block text-xs text-muted-foreground">
              {e.status}
            </span>
          )}
      </span>
    </button>
  );

  const chips = (
    <div
      role="group"
      aria-label="ตัวกรองปฏิทิน"
      className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
    >
      {categories.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={visible.includes(c)}
          onClick={() =>
            setVisible((v) =>
              v.includes(c) ? v.filter((a) => a !== c) : [...v, c],
            )
          }
          className={cn(
            "min-h-11 rounded-full border px-1 py-1.5 text-sm font-medium max-[359px]:text-xs sm:min-h-9 transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:px-4 dark:hover:brightness-110",
            colors[c].tone,
            visible.includes(c)
              ? "border-transparent"
              : "border-current bg-transparent dark:bg-transparent",
          )}
        >
          {colors[c].name}
        </button>
      ))}
    </div>
  );
  const select =
    "h-10 min-w-0 text-sm cursor-pointer rounded-lg border bg-card px-1 font-semibold focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-lg";

  return (
    <div id="holiday-calendar" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold sm:text-2xl">ปฏิทินวันหยุด</h1>
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={cn(
                "rounded-md px-3 py-1.5 font-normal transition-colors",
                viewMode === "month"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              เดือน
            </button>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={cn(
                "rounded-md px-3 py-1.5 font-normal transition-colors",
                viewMode === "week"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              7 วันข้างหน้า
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              resetReminderForm();
              setRemOpen(true);
            }}
            className="gap-1 px-3"
          >
            <RiAlarmLine className="size-4" />
            ตั้งเตือนซ้ำ
          </Button>
          {canManageHolidays && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setHStart(today);
                setHEnd(today);
                setHError("");
                setHolidayOpen(true);
              }}
              className="gap-1 px-3"
            >
              <RiCalendarEventLine className="size-4" />
              เพิ่มวันปิดร้าน / วันหยุด
            </Button>
          )}
          <Button
            onClick={() => open(today.startsWith(cursor) ? today : first, true)}
            className="gap-1 bg-[#1f3123] px-3 text-[#f0e3c2] hover:bg-[#314d37] dark:bg-[#344a35]"
          >
            <RiAddLine className="size-4" />
            เพิ่มโน้ต
          </Button>
        </div>
      </header>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
        <Card className="min-w-0 space-y-4 p-2.5 shadow-none sm:p-4">
          {viewMode === "month" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="icon"
                variant="ghost"
                aria-label="เดือนก่อนหน้า"
                disabled={cursor === "2000-01"}
                onClick={() => move(year, month - 1)}
                className="size-8"
              >
                <RiArrowLeftSLine className="size-5" />
              </Button>
              <select
                aria-label="เลือกเดือน"
                className={select}
                value={month}
                onChange={(e) => move(year, +e.target.value)}
              >
                {months.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="เลือกปี พ.ศ."
                className={select}
                value={year}
                onChange={(e) => move(+e.target.value, month)}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y + 543}
                  </option>
                ))}
              </select>
              <Button
                size="icon"
                variant="ghost"
                aria-label="เดือนถัดไป"
                disabled={cursor === "2100-12"}
                onClick={() => move(year, month + 1)}
                className="size-8"
              >
                <RiArrowRightSLine className="size-5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => move(+today.slice(0, 4), +today.slice(5, 7) - 1)}
                className="ml-auto px-2"
              >
                วันนี้
              </Button>
            </div>
          )}

          <div className="hidden sm:block">{chips}</div>
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 text-sm font-medium sm:hidden"
              >
                <RiFilter3Line className="size-4" aria-hidden />
                ตัวกรอง
                <span className="text-xs tabular-nums text-muted-foreground">
                  {visible.length}/{categories.length}
                </span>
                <span aria-hidden className="ml-auto flex gap-1">
                  {categories
                    .filter((c) => visible.includes(c))
                    .map((c) => (
                      <span
                        key={c}
                        className={cn("size-2.5 rounded-full", colors[c].dot)}
                      />
                    ))}
                </span>
                <RiArrowDownSLine
                  aria-hidden
                  className={cn("size-4", filterOpen && "rotate-180")}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent
              aria-label="เลือกหมวดปฏิทิน"
              align="center"
              collisionPadding={12}
              className="max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] space-y-3 overflow-y-auto sm:hidden"
            >
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">แสดงในปฏิทิน</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setVisible(
                      visible.length === categories.length ? [] : categories,
                    )
                  }
                >
                  {visible.length === categories.length
                    ? "ล้างทั้งหมด"
                    : "เลือกทั้งหมด"}
                </Button>
              </div>
              {chips}
              <Button
                className="h-11 w-full"
                onClick={() => setFilterOpen(false)}
              >
                เสร็จสิ้น
              </Button>
            </PopoverContent>
          </Popover>

          {failed ? (
            <div className="py-12 text-center">
              <p role="alert" className="mb-3 text-sm text-destructive">
                โหลดข้อมูลปฏิทินไม่สำเร็จ
              </p>
              <Button onClick={() => reload((v) => v + 1)}>ลองใหม่</Button>
            </div>
          ) : viewMode === "week" ? (
            <div className="space-y-4">
              {/* 7-day horizontal date strip (inspired by mobile timetable layout) */}
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <div className="grid grid-cols-7 gap-1.5">
                  {next7Days.map((day) => {
                    const isSelected = day === weekActiveDay;
                    const dayNum = Number(day.slice(-2));
                    const weekdayIdx = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
                    const weekdayShort = weekdays[weekdayIdx];
                    const dayCats = categories.filter((c) =>
                      visible.includes(c) &&
                      events.some((e) => e.category === c && includesDay(e, day)),
                    );
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setWeekActiveDay(day)}
                        aria-pressed={isSelected}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-xl py-2 transition-colors",
                          isSelected
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-card text-foreground hover:bg-muted",
                        )}
                      >
                        <span className="text-sm font-semibold tabular-nums leading-tight">
                          {dayNum}
                        </span>
                        <span
                          className={cn(
                            "mt-0.5 text-[10px] leading-tight",
                            isSelected ? "text-primary-foreground/85" : "text-muted-foreground",
                          )}
                        >
                          {weekdayShort}
                        </span>
                        <span className="mt-1 flex h-1.5 items-center justify-center gap-0.5" aria-hidden>
                          {dayCats.map((c) => (
                            <span
                              key={c}
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                colors[c].dot,
                                isSelected && "ring-1 ring-primary-foreground/60",
                              )}
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => shiftWeek(-7)}
                    className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 font-normal text-muted-foreground hover:bg-card hover:text-foreground"
                  >
                    <RiArrowLeftSLine className="size-4" />
                    สัปดาห์ก่อน
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWeekStart(today);
                      setWeekActiveDay(today);
                      setCursor(today.slice(0, 7));
                    }}
                    className="rounded-md px-2 py-1 font-normal text-foreground hover:bg-card"
                  >
                    {label(weekActiveDay)}
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftWeek(7)}
                    className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 font-normal text-muted-foreground hover:bg-card hover:text-foreground"
                  >
                    สัปดาห์ถัดไป
                    <RiArrowRightSLine className="size-4" />
                  </button>
                </div>
              </div>

              {/* Selected day's clean left-accented schedule cards */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-sm font-medium text-foreground">
                    {weekActiveDay === today
                      ? `วันนี้ · ${label(weekActiveDay)}`
                      : weekActiveDay === addDaysKey(today, 1)
                        ? `พรุ่งนี้ · ${label(weekActiveDay)}`
                        : label(weekActiveDay)}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                    {activeWeekItems.length} รายการ
                  </span>
                </div>

                {activeWeekItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-8 text-center">
                    <p className="text-xs text-muted-foreground">ไม่มีรายการในวันนี้</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => open(weekActiveDay, true)}
                      className="gap-1"
                    >
                      <RiAddLine className="size-3.5" />
                      เพิ่มโน้ตวันนี้
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeWeekItems.map((item) => (
                      <button
                        key={key(item)}
                        type="button"
                        onClick={() => open(weekActiveDay)}
                        className="flex w-full items-stretch overflow-hidden rounded-xl border bg-card text-left transition-colors hover:bg-muted/40"
                      >
                        <span
                          className={cn("w-1.5 shrink-0", colors[item.category].dot)}
                          aria-hidden
                        />
                        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-3.5 py-3">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              {isHolidayCat(item.category) && (
                                <FlagIcon category={item.category} />
                              )}
                              <span className="truncate">{item.title}</span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {period(item)}
                              {item.status ? ` · ${item.status}` : ""}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full border bg-muted/40 px-2.5 py-0.5 text-[10px] text-muted-foreground">
                            {colors[item.category].name}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border">
              <div className="grid grid-cols-7 rounded-t-xl bg-muted">
                {weekdays.map((w) => (
                  <div key={w} className="py-2 text-center text-sm font-medium">
                    {w}
                  </div>
                ))}
              </div>
              {weekRows(year, month).map((days) => {
                const bars = strips(days, list);
                const lanes = Math.max(2, ...bars.map((b) => b.row + 1));
                return (
                  <div
                    key={days[0]}
                    className="relative grid grid-cols-7 border-t"
                  >
                    {days.map((day, i) => {
                      const active = day.startsWith(cursor);
                      const items = list.filter((e) => includesDay(e, day));
                      const tip = items
                        .map(
                          (e) =>
                            e.title +
                            " · " +
                            period(e) +
                            (e.status ? " · " + e.status : ""),
                        )
                        .join("\n");
                      return (
                        <button
                          key={day}
                          disabled={!active}
                          type="button"
                          aria-label={label(day, true) + (tip ? " " + tip : "")}
                          aria-current={day === today ? "date" : undefined}
                          onClick={() => open(day)}
                          onMouseEnter={() => setHover(day)}
                          onMouseLeave={() => setHover("")}
                          onFocus={() => setHover(day)}
                          onBlur={() => setHover("")}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setHover("");
                          }}
                          className={cn(
                            "relative flex min-h-14 min-w-0 flex-col items-center p-1 text-sm font-medium hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:items-start sm:p-1.5 sm:pb-[var(--bars)]",
                            i > 0 && "border-l",
                            i > 4 && "bg-muted/40",
                            !active && "bg-muted/30 text-muted-foreground/50",
                          )}
                          style={
                            {
                              "--bars": lanes * 25 + 10 + "px",
                            } as React.CSSProperties
                          }
                        >
                          <span
                            className={cn(
                              "grid size-7 place-items-center rounded-full",
                              today === day &&
                                "bg-primary text-primary-foreground",
                            )}
                          >
                            {+day.slice(-2)}
                          </span>
                          <span className="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">
                            {categories
                              .filter((c) =>
                                items.some((e) => e.category === c),
                              )
                              .map((c) => (
                                <span
                                  key={c}
                                  className={cn(
                                    "size-1.5 rounded-full",
                                    colors[c].dot,
                                  )}
                                />
                              ))}
                          </span>
                          {items.length > 0 && hover === day && (
                            <span
                              role="tooltip"
                              className={cn(
                                "pointer-events-none absolute bottom-full z-20 mb-1 hidden w-64 space-y-1.5 rounded-lg border bg-popover p-2.5 text-left text-xs text-popover-foreground shadow-lg sm:block",
                                i < 2
                                  ? "left-0"
                                  : i > 4
                                    ? "right-0"
                                    : "left-1/2 -translate-x-1/2",
                              )}
                            >
                              {items.map((item) => (
                                <span
                                  key={key(item)}
                                  className={cn(
                                    "flex items-start gap-2 rounded-md px-2 py-1.5 leading-snug",
                                    tone(item),
                                  )}
                                >
                                  {isHolidayCat(item.category) && (
                                    <span className="mt-0.5 shrink-0">
                                      <FlagIcon category={item.category} />
                                    </span>
                                  )}
                                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                    <span className="block font-medium">
                                      {item.title}
                                    </span>
                                    <span className="block text-[10px] opacity-85">
                                      {period(item)}
                                      {item.status ? ` · ${item.status}` : ""}
                                    </span>
                                  </span>
                                </span>
                              ))}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 top-10 hidden auto-rows-[22px] grid-cols-7 gap-y-[3px] sm:grid"
                    >
                      {bars.map(({ event, start, end, row }) => (
                        <div
                          key={key(event)}
                          className={cn(
                            "mx-0.5 flex items-center gap-1 truncate rounded px-1.5 text-xs leading-[22px]",
                            tone(event),
                          )}
                          style={{
                            gridColumn: start + 1 + " / " + (end + 2),
                            gridRow: row + 1,
                          }}
                        >
                          {isHolidayCat(event.category) && (
                            <FlagIcon category={event.category} />
                          )}
                          <span className="truncate">
                            {event.clock ? `${event.clock} ` : ""}
                            {event.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">
            {year === 2027
              ? "ข้อมูลปี 2570 อ้างอิงวันหยุดราชการ เอกชนส่วนใหญ่ และวันหยุดจีน"
              : year === 2028
                ? "ปี 2571 แสดงวันประจำปีและวันคาดการณ์ สามารถกดเพิ่มวันหยุดเองได้"
                : "ยังไม่มีข้อมูลวันหยุดสำหรับปีนี้ คุณยังบันทึกโน้ตหรือเพิ่มวันปิดร้านเองได้"}
          </p>
        </Card>

        <aside className="grid min-w-0 items-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <Card className="p-4 shadow-none">
            <h2 className="mb-1 font-semibold">กำหนดการเดือนนี้</h2>
            <div className="max-h-96 divide-y overflow-y-auto">
              {!loading && !failed && list.map(agenda)}
            </div>
            {!loading && !failed && !list.length && (
              <p className="py-4 text-sm text-muted-foreground">
                ไม่มีรายการตามตัวกรอง
              </p>
            )}
          </Card>
        </aside>
      </div>

      {/* Centered Day Detail Modal (click overlay to close, uses custom DatePicker) */}
      {dayOpen && (
        <div
          id="calendar-day-overlay"
          role="presentation"
          onClick={() => {
            if (!busy) setDayOpen(false);
          }}
          className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="day-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border bg-card p-5 text-foreground shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b pb-3">
              <h2 id="day-title" className="text-lg font-semibold">
                {selected && label(selected, true)}
              </h2>
              <Button
                aria-label="ปิด"
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={() => setDayOpen(false)}
              >
                <RiCloseLine className="size-5" />
              </Button>
            </div>

            {loading && <p role="status" className="text-sm text-muted-foreground">กำลังโหลด…</p>}
            {failed && (
              <Button onClick={() => reload((v) => v + 1)}>โหลดข้อมูลอีกครั้ง</Button>
            )}

            <div className="space-y-2.5">
              {dayEvents.length === 0 && !loading && (
                <p className="py-2 text-sm text-muted-foreground">
                  ยังไม่มีรายการในวันนี้
                </p>
              )}
              {dayEvents.map((e) => (
                <section
                  key={key(e)}
                  className="space-y-1.5 rounded-xl border border-border bg-muted/35 p-3.5 text-sm text-foreground"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="flex items-center gap-2 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">
                      {isHolidayCat(e.category) && <FlagIcon category={e.category} />}
                      <span>{e.title}</span>
                      <span
                        className={cn("h-2 w-2 shrink-0 rounded-full", colors[e.category].dot)}
                        title={colors[e.category].name}
                        aria-hidden
                      />
                    </h3>
                    <div className="flex shrink-0 items-center gap-1">
                      {e.category === "note" ? (
                        <>
                          <Button
                            aria-label="แก้ไขโน้ต"
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            onClick={() => {
                              setNoteDate(selected);
                              setEdit(e.id);
                              setBody(e.title);
                              setClock(e.clock);
                              field.current?.focus();
                            }}
                          >
                            <RiEditLine className="size-4" />
                          </Button>
                          <Button
                            aria-label="ลบโน้ต"
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            onClick={() => void save(e.id)}
                          >
                            <RiDeleteBinLine className="size-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                            {colors[e.category].name}
                          </span>
                          {canManageHolidays && isHolidayCat(e.category) && (
                            <Button
                              aria-label="ลบวันหยุดนี้"
                              variant="ghost"
                              size="icon"
                              disabled={busy}
                              onClick={() => void handleDeleteHoliday(e.id)}
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            >
                              <RiDeleteBinLine className="size-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {period(e)} {e.status}
                  </p>
                  {e.detail && (
                    <p className="text-xs text-foreground/90">{e.detail}</p>
                  )}
                  {e.href && (
                    <Link
                      href={e.href}
                      onClick={() => setDayOpen(false)}
                      className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-primary underline underline-offset-4"
                    >
                      เปิดดูออเดอร์ →
                    </Link>
                  )}
                  {e.source.startsWith("https://") && (
                    <a
                      className="inline-flex items-center gap-1 py-1 text-xs text-muted-foreground underline hover:text-foreground"
                      target="_blank"
                      rel="noreferrer"
                      href={e.source}
                    >
                      ดูแหล่งข้อมูล
                      <RiExternalLinkLine className="size-3" />
                    </a>
                  )}
                </section>
              ))}
            </div>

            <form
              className="mt-5 space-y-3 border-t pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="daily-note" className="text-sm font-medium">
                  {edit ? "แก้ไขโน้ต" : "เพิ่ม / แก้โน้ตของฉัน"}
                </label>
                <div className="flex items-center gap-2">
                  <div className="w-[155px]">
                    <DatePicker
                      id="calendar-note-date"
                      aria-label="วันที่นัดหมาย"
                      value={noteDate}
                      onChange={setNoteDate}
                      disabled={busy}
                    />
                  </div>
                  <input
                    type="time"
                    aria-label="เวลานัดหมาย"
                    value={clock}
                    disabled={busy}
                    onChange={(e) => setClock(e.target.value)}
                    className="h-9 rounded-md border bg-background px-2 text-sm dark:[color-scheme:dark]"
                  />
                </div>
              </div>
              <textarea
                ref={field}
                id="daily-note"
                maxLength={500}
                rows={3}
                disabled={busy}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="จดนัดหมายหรืองานที่ต้องทำ…"
                className="w-full rounded-lg border bg-background p-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
              />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                {edit && (
                  <Button
                    type="button"
                    disabled={busy}
                    variant="outline"
                    onClick={() => {
                      reset();
                      setNoteDate(selected);
                    }}
                  >
                    ยกเลิก
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={busy || !body.trim()}
                  className="h-10 flex-1 bg-[#1f3123] text-[#f0e3c2] hover:bg-[#334e39] dark:bg-[#344a35]"
                >
                  {busy ? "กำลังบันทึก…" : edit ? "บันทึกการแก้ไข" : "บันทึกโน้ต"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Centered Add Holiday / Shop Closure Modal */}
      {holidayOpen && (
        <div
          id="calendar-holiday-overlay"
          role="presentation"
          onClick={() => {
            if (!hBusy) setHolidayOpen(false);
          }}
          className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-6"
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="holiday-modal-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveHoliday}
            className="w-full max-w-lg space-y-4 rounded-t-2xl border bg-card p-5 text-foreground shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 border-b pb-3">
              <h2 id="holiday-modal-title" className="text-lg font-semibold">
                เพิ่มวันปิดร้าน / วันหยุดพิเศษ
              </h2>
              <Button
                type="button"
                aria-label="ปิด"
                variant="ghost"
                size="icon"
                disabled={hBusy}
                onClick={() => setHolidayOpen(false)}
              >
                <RiCloseLine className="size-5" />
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="holiday-category">ประเภท</Label>
              <select
                id="holiday-category"
                value={hCategory}
                onChange={(e) => setHCategory(e.target.value as "business" | "thai" | "china")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="business">เอกชน / วันปิดร้าน</option>
                <option value="thai">ราชการไทย</option>
                <option value="china">วันหยุดจีน</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="holiday-title">ชื่อวันหยุด / วันปิดร้าน</Label>
              <Input
                id="holiday-title"
                value={hTitle}
                onChange={(e) => setHTitle(e.target.value)}
                placeholder="เช่น ปิดร้านไปต่างจังหวัด, วันหยุดพิเศษ"
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="holiday-start">วันที่เริ่มต้น</Label>
                <DatePicker
                  id="holiday-start"
                  value={hStart}
                  onChange={(v) => {
                    setHStart(v);
                    if (!hEnd || hEnd < v) setHEnd(v);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="holiday-end">วันที่สิ้นสุด</Label>
                <DatePicker id="holiday-end" value={hEnd} onChange={setHEnd} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="holiday-status">ป้ายสถานะ</Label>
                <Input
                  id="holiday-status"
                  value={hStatus}
                  onChange={(e) => setHStatus(e.target.value)}
                  placeholder="เช่น วันปิดร้าน"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="holiday-detail">รายละเอียด (ไม่บังคับ)</Label>
                <Input
                  id="holiday-detail"
                  value={hDetail}
                  onChange={(e) => setHDetail(e.target.value)}
                  placeholder="หมายเหตุสั้นๆ"
                />
              </div>
            </div>

            {hError && (
              <p role="alert" className="text-sm text-destructive">
                {hError}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={hBusy}
                onClick={() => setHolidayOpen(false)}
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                disabled={hBusy || !hTitle.trim()}
                className="bg-[#1f3123] text-[#f0e3c2] hover:bg-[#334e39] dark:bg-[#344a35]"
              >
                {hBusy ? "กำลังบันทึก…" : "บันทึกวันหยุด"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Centered Recurring Reminders Modal */}
      {remOpen && (
        <div
          id="calendar-reminder-overlay"
          role="presentation"
          onClick={() => {
            if (!rBusy) setRemOpen(false);
          }}
          className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reminder-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-t-2xl border bg-card p-5 text-foreground shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 border-b pb-3">
              <h2 id="reminder-modal-title" className="text-lg font-semibold">
                ตั้งเตือนซ้ำ (บัตรเครดิต / งานประจำเดือน)
              </h2>
              <Button
                type="button"
                aria-label="ปิด"
                variant="ghost"
                size="icon"
                disabled={rBusy}
                onClick={() => setRemOpen(false)}
              >
                <RiCloseLine className="size-5" />
              </Button>
            </div>

            <form onSubmit={handleSaveReminder} className="space-y-3.5">
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: "3 วันสิ้นเดือน + 3 วันต้นเดือน",
                    rec: "month_end_and_start" as const,
                    lead: 3,
                    intv: 3,
                  },
                  { label: "3 วันสิ้นเดือน", rec: "month_end" as const, lead: 3, intv: 3 },
                  { label: "3 วันต้นเดือน (1–3)", rec: "month_start" as const, lead: 3, intv: 3 },
                  { label: "ทุก 3 วัน", rec: "every_n_days" as const, lead: 0, intv: 3 },
                  { label: "ทุกเดือนวันที่…", rec: "monthly_day" as const, lead: 3, intv: 3 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setRRecurrence(p.rec);
                      setRLeadDays(p.lead);
                      setRInterval(p.intv);
                    }}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-normal transition-colors",
                      rRecurrence === p.rec
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-muted",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reminder-title">ชื่อรายการเตือน</Label>
                <Input
                  id="reminder-title"
                  value={rTitle}
                  onChange={(e) => setRTitle(e.target.value)}
                  placeholder="เช่น จ่ายบัตรเครดิต, จ่ายค่าเน็ต"
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {rRecurrence === "every_n_days" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="reminder-interval">เตือนทุกกี่วัน</Label>
                      <Input
                        id="reminder-interval"
                        type="number"
                        min={1}
                        max={365}
                        value={rInterval}
                        onChange={(e) => setRInterval(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reminder-start">เริ่มนับจากวันที่</Label>
                      <DatePicker
                        id="reminder-start"
                        value={rStartDate}
                        onChange={setRStartDate}
                      />
                    </div>
                  </>
                ) : rRecurrence === "monthly_day" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="reminder-dom">วันที่ของทุกเดือน (1–31)</Label>
                      <Input
                        id="reminder-dom"
                        type="number"
                        min={1}
                        max={31}
                        value={rDayOfMonth}
                        onChange={(e) => setRDayOfMonth(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reminder-lead">เตือนล่วงหน้า (วัน)</Label>
                      <Input
                        id="reminder-lead"
                        type="number"
                        min={0}
                        max={31}
                        value={rLeadDays}
                        onChange={(e) => setRLeadDays(Number(e.target.value))}
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="reminder-lead-span">
                      จำนวนวันที่ให้เตือน (
                      {rRecurrence === "month_end_and_start"
                        ? "ก่อนสิ้นเดือน และนับจากวันที่ 1 ของเดือน"
                        : rRecurrence === "month_end"
                          ? "นับถอยหลังจากสิ้นเดือน"
                          : "นับจากวันที่ 1 ของเดือน"}
                      )
                    </Label>
                    <Input
                      id="reminder-lead-span"
                      type="number"
                      min={1}
                      max={31}
                      value={rLeadDays}
                      onChange={(e) => setRLeadDays(Number(e.target.value))}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reminder-note">โน้ต / รายละเอียด (กำหนดเองได้)</Label>
                <textarea
                  id="reminder-note"
                  rows={3}
                  maxLength={500}
                  value={rNote}
                  onChange={(e) => setRNote(e.target.value)}
                  placeholder="เช่น เช็กยอดบัตร KBank / จ่ายเต็มจำนวนก่อนตัดรอบ…"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              {rError && (
                <p role="alert" className="text-sm text-destructive">
                  {rError}
                </p>
              )}

              <div className="flex gap-2">
                {rEditId !== null && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={rBusy}
                    onClick={resetReminderForm}
                  >
                    ยกเลิกแก้ไข
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={rBusy || !rTitle.trim()}
                  className="flex-1 bg-[#1f3123] text-[#f0e3c2] hover:bg-[#334e39] dark:bg-[#344a35]"
                >
                  {rBusy
                    ? "กำลังบันทึก…"
                    : rEditId !== null
                      ? "บันทึกการแก้ไข"
                      : "บันทึกรายการเตือนซ้ำ"}
                </Button>
              </div>
            </form>

            {reminders.length > 0 && (
              <div className="space-y-2 border-t pt-4">
                <h3 className="text-sm font-medium text-foreground">
                  รายการเตือนซ้ำที่ตั้งไว้ ({reminders.length})
                </h3>
                <ul className="space-y-2">
                  {reminders.map((rem) => (
                    <li
                      key={rem.id}
                      className="flex items-start justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate font-medium text-foreground">{rem.title}</p>
                        <p className="text-muted-foreground">
                          {rem.recurrence === "month_end_and_start"
                            ? `เตือน ${rem.lead_days} วันก่อนสิ้นเดือน + วันที่ 1–${rem.lead_days} ของทุกเดือน`
                            : rem.recurrence === "month_end"
                              ? `เตือน ${rem.lead_days} วันสุดท้ายของทุกเดือน`
                              : rem.recurrence === "month_start"
                                ? `เตือนวันที่ 1–${rem.lead_days} ของทุกเดือน`
                                : rem.recurrence === "every_n_days"
                                  ? `ทุก ${rem.interval_days} วัน (เริ่ม ${rem.start_date})`
                                  : `ทุกเดือนวันที่ ${rem.day_of_month} (ล่วงหน้า ${rem.lead_days} วัน)`}
                        </p>
                        {rem.note && (
                          <p className="whitespace-pre-wrap text-foreground/80 [overflow-wrap:anywhere]">
                            โน้ต: {rem.note}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={rBusy}
                          aria-label="แก้ไขรายการเตือนซ้ำ"
                          onClick={() => {
                            setREditId(rem.id);
                            setRTitle(rem.title);
                            setRRecurrence(rem.recurrence);
                            setRLeadDays(rem.lead_days);
                            setRInterval(rem.interval_days);
                            setRDayOfMonth(rem.day_of_month);
                            setRStartDate(rem.start_date || today);
                            setRNote(rem.note || "");
                            setRError("");
                          }}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        >
                          <RiEditLine className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={rBusy}
                          aria-label="ลบรายการเตือนซ้ำ"
                          onClick={() => void handleDeleteReminder(rem.id)}
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        >
                          <RiDeleteBinLine className="size-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
