"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEditLine,
  RiExternalLinkLine,
} from "@remixicon/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  getCalendar,
  changeNote,
  type CalendarEvent as Event,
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
        <polygon fill="#FFDE00" points="5,2.2 5.7,4.3 7.9,4.3 6.1,5.6 6.8,7.7 5,6.4 3.2,7.7 3.9,5.6 2.1,4.3 4.3,4.3" />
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

function tone(e: Event) {
  return e.status === "วันทำงาน"
    ? "bg-muted text-foreground ring-1 ring-inset ring-border"
    : colors[e.category].tone;
}

export default function CalendarPage() {
  const [today, setToday] = useState(todayKey);
  const [cursor, setCursor] = useState(today.slice(0, 7));
  const [year, m] = cursor.split("-").map(Number);
  const month = m - 1;
  const [visible, setVisible] = useState(categories);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, reload] = useState(0);
  const [hover, setHover] = useState("");
  const [selected, setSelected] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [noteDate, setNoteDate] = useState("");
  const [body, setBody] = useState("");
  const [clock, setClock] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(timer);
  }, []);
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
  const first = cursor + "-01",
    last = dateKey(year, month + 1, 0);
  const list = events.filter(
    (e) => visible.includes(e.category) && e.start <= last && e.end >= first,
  );
  const dayEvents = events.filter((e) => includesDay(e, selected));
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
    dialog.current?.showModal();
    if (focus) field.current?.focus();
  }
  async function save(remove?: number) {
    if (busy || (!remove && !body.trim())) return;
    if (remove && !window.confirm("ลบโน้ตนี้หรือไม่?")) return;
    setBusy(true);
    setError("");
    try {
      await changeNote(
        remove ?? edit,
        remove ? undefined : { date: noteDate, body: body.trim(), clock },
      );
      if (!remove && noteDate !== selected) {
        move(Number(noteDate.slice(0, 4)), Number(noteDate.slice(5, 7)) - 1);
        setSelected(noteDate);
      }
      if (!remove || remove === edit) reset();
      if (!remove && !visible.includes("note"))
        setVisible((v) => [...v, "note"]);
      reload((v) => v + 1);
    } catch {
      setError("บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองใหม่");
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
        {e.category === "china" || e.category === "thai" || e.category === "business" ? (
          <FlagIcon category={e.category} />
        ) : (
          <span className={cn("mt-0.5 block size-2.5 rounded-full", colors[e.category].dot)} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">{period(e)}</span>
        <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">
          {e.title}
        </span>
        {(e.category === "business" || e.category === "installment") && e.status && (
          <span className="block text-xs text-muted-foreground">
            {e.status}
          </span>
        )}
      </span>
    </button>
  );
  const select =
    "h-10 min-w-0 text-sm cursor-pointer rounded-lg border bg-card px-1 font-semibold focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-lg";
  return (
    <div id="holiday-calendar" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold sm:text-2xl">ปฏิทินวันหยุด</h1>
        <Button
          onClick={() => open(today.startsWith(cursor) ? today : first, true)}
          className="gap-1 bg-[#1f3123] px-3 text-[#f0e3c2] hover:bg-[#314d37] dark:bg-[#344a35]"
        >
          <RiAddLine className="size-4" />
          เพิ่มโน้ต
        </Button>
      </header>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
        <Card className="min-w-0 space-y-4 p-2.5 shadow-none sm:p-4">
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
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <label
                key={c}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-2 text-xs sm:text-sm"
              >
                <input
                  type="checkbox"
                  className="size-3.5 accent-[#375438]"
                  checked={visible.includes(c)}
                  onChange={() =>
                    setVisible((v) =>
                      v.includes(c) ? v.filter((a) => a !== c) : [...v, c],
                    )
                  }
                />
                {c === "china" || c === "thai" || c === "business" ? (
                  <FlagIcon category={c} />
                ) : (
                  <span className={cn("size-2.5 rounded-full", colors[c].dot)} />
                )}
                {colors[c].name}
              </label>
            ))}
          </div>
          {failed ? (
            <div
              role="alert"
              className="flex items-center justify-between p-2 text-sm"
            >
              โหลดปฏิทินไม่สำเร็จ
              <Button variant="outline" onClick={() => reload((v) => v + 1)}>
                ลองใหม่
              </Button>
            </div>
          ) : loading ? (
            <div
              className="h-80 animate-pulse rounded-xl bg-muted"
              role="status"
              aria-label="กำลังโหลดปฏิทิน"
            />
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
                      const active = day.startsWith(cursor),
                        items = list.filter((e) => includesDay(e, day));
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
                                  {(item.category === "china" || item.category === "thai" || item.category === "business") && (
                                    <span className="mt-0.5 shrink-0">
                                      <FlagIcon category={item.category} />
                                    </span>
                                  )}
                                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                    <span className="block font-medium">{item.title}</span>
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
                          {(event.category === "china" || event.category === "thai" || event.category === "business") && (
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
              ? "ข้อมูลปี 2570 ยังรอวันพืชมงคลและประกาศเพิ่มเติม"
              : year === 2028
                ? "ปี 2571 แสดงวันประจำปีและวันคาดการณ์ รอประกาศช่วงหยุดยาวจีน วันพืชมงคล และตารางขนส่ง"
                : "ยังไม่มีข้อมูลวันหยุดสำหรับปีนี้ คุณยังบันทึกโน้ตได้"}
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
      <dialog
        ref={dialog}
        aria-labelledby="day-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        className="m-auto mb-0 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border bg-card p-4 text-foreground shadow-xl backdrop:bg-black/45 sm:mb-auto sm:rounded-2xl sm:p-6"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="day-title" className="text-lg font-semibold">
            {selected && label(selected, true)}
          </h2>
          <Button
            aria-label="ปิด"
            variant="ghost"
            size="icon"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <RiCloseLine className="size-5" />
          </Button>
        </div>
        {loading && <p role="status">กำลังโหลด…</p>}
        {failed && (
          <Button onClick={() => reload((v) => v + 1)}>โหลดข้อมูลอีกครั้ง</Button>
        )}
        <div className="space-y-2">
          {dayEvents.map((e) => (
            <section
              key={key(e)}
              className="space-y-1.5 rounded-xl border border-border bg-muted/35 p-3 text-sm text-foreground"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">
                  {(e.category === "china" || e.category === "thai" || e.category === "business") && (
                    <FlagIcon category={e.category} />
                  )}
                  <span>{e.title}</span>
                </h3>
                {e.category === "note" ? (
                  <div className="flex shrink-0">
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
                  </div>
                ) : (
                  <span className="shrink-0 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                    {colors[e.category].name}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {period(e)} {e.status}
              </p>
              {e.detail && <p className="text-xs text-foreground/90">{e.detail}</p>}
              {e.href && (
                <Link
                  href={e.href}
                  onClick={() => dialog.current?.close()}
                  className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-primary underline underline-offset-4"
                >
                  เปิดดูออเดอร์ →
                </Link>
              )}
              {e.source.startsWith("https://") && (
                <a
                  className="inline-flex items-center gap-1 py-1 text-xs underline"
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
          className="mt-4 space-y-3 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="flex items-center justify-between">
            <label htmlFor="daily-note" className="font-medium">
              {edit ? "แก้ไขโน้ต" : "โน้ตของฉัน"}
            </label>
            <input
              type="time"
              aria-label="เวลานัดหมาย"
              value={clock}
              disabled={busy}
              onChange={(e) => setClock(e.target.value)}
              className="rounded-lg border bg-background p-2 text-sm dark:[color-scheme:dark]"
            />
          </div>
          <label className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            วันที่
            <input
              aria-label="วันที่นัดหมาย"
              type="date"
              required
              min="2000-01-01"
              max="2100-12-31"
              value={noteDate}
              disabled={busy}
              onChange={(e) => setNoteDate(e.target.value)}
              className="min-w-0 rounded-lg border bg-background p-2 text-foreground dark:[color-scheme:dark]"
            />
          </label>
          <textarea
            ref={field}
            id="daily-note"
            maxLength={500}
            rows={3}
            disabled={busy}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="จดนัดหมายหรืองานที่ต้องทำ…"
            className="w-full rounded-lg border bg-background p-3 focus-visible:ring-2 focus-visible:ring-ring"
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
              className="h-11 flex-1 bg-[#1f3123] text-[#f0e3c2] hover:bg-[#334e39] dark:bg-[#344a35]"
            >
              {busy ? "กำลังบันทึก…" : edit ? "บันทึกการแก้ไข" : "บันทึกโน้ต"}
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
