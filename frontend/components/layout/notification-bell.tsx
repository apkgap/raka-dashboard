"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RiCalendarLine,
  RiCheckDoubleLine,
  RiInformationLine,
  RiLoader4Line,
  RiWallet3Line,
  RiArrowRightSLine,
  RiAlarmLine,
  RiRefreshLine,
  RiNotification3Line,
  RiShoppingCartLine,
} from "@remixicon/react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type NotificationType,
} from "@/lib/api/notifications";

import { cn } from "@/lib/utils";

const kinds = {
  calendar: {
    icon: RiCalendarLine,
    label: "ปฏิทิน",
    tone: "bg-[#dce9f9] text-[#204e7a] dark:bg-[#263d56] dark:text-[#c4e0fc]",
  },
  order: {
    icon: RiShoppingCartLine,
    label: "ออเดอร์",
    tone: "bg-[#dff2ef] text-[#1a5e56] dark:bg-[#1f3f3a] dark:text-[#bfece5]",
  },
  payment: {
    icon: RiWallet3Line,
    label: "การชำระเงิน",
    tone: "bg-[#f5e8c7] text-[#70460b] dark:bg-[#49391c] dark:text-[#ffe4a9]",
  },
  system: {
    icon: RiInformationLine,
    label: "ระบบ",
    tone: "bg-muted text-foreground",
  },
  reminder: {
    icon: RiAlarmLine,
    label: "เตือนซ้ำ",
    tone: "bg-[#efe2fa] text-[#5e2d8a] dark:bg-[#3d294f] dark:text-[#e6d0fa]",
  },
} satisfies Record<
  NotificationType | "reminder",
  { icon: typeof RiCalendarLine; label: string; tone: string }
>;
const filters = ["ทั้งหมด", "ยังไม่อ่าน", "ต้องติดตาม"] as const;
const timeZone = "Asia/Bangkok";
const dateFmt = new Intl.DateTimeFormat("th-TH", {
  timeZone,
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat("th-TH", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
});
function readable(text: string) {
  return text.replace(
    /\b(\d{4}-\d{2}-\d{2})(?:\s+[–-]\s+(\d{4}-\d{2}-\d{2}))?\b/g,
    (raw, start: string, end?: string) => {
      const a = new Date(start);
      const b = new Date(end ?? start);
      if (!(a <= b)) return raw;
      return (end ? dateFmt.formatRange(a, b) : dateFmt.format(a)).replaceAll(
        " ",
        "\u00a0",
      );
    },
  );
}

function NotificationRow({
  item,
  onOpen,
  disabled,
}: {
  item: NotificationItem;
  onOpen: () => void;
  disabled: boolean;
}) {
  const repeat = item.type === "calendar" && item.title.startsWith("เตือนซ้ำ:");
  const {
    icon: Icon,
    label,
    tone,
  } = kinds[repeat ? "reminder" : item.type] ?? kinds.system;
  const unread = !item.read_at;
  const danger = item.severity === "danger";
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onOpen}
        className={cn(
          "group flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5",
          unread && "bg-primary/[0.04]",
        )}
      >
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full",
            tone,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{label}</span>
            {item.severity !== "info" && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-medium",
                  danger
                    ? "bg-[#fae0e2] text-[#922d41] dark:bg-[#562c32] dark:text-[#ffd5d8]"
                    : "bg-[#f4e9cf] text-[#71501a] dark:bg-[#49391c] dark:text-[#ffe4a9]",
                )}
              >
                {danger ? "เร่งด่วน" : "ต้องติดตาม"}
              </span>
            )}
            <time dateTime={item.created_at} className="ml-auto tabular-nums">
              {timeFmt.format(new Date(item.created_at))}
            </time>
            {unread && (
              <span className="size-2 rounded-full bg-primary">
                <span className="sr-only">ยังไม่อ่าน</span>
              </span>
            )}
          </span>
          <span
            className={cn(
              "block text-[15px] leading-snug",
              unread ? "font-semibold" : "font-medium",
            )}
          >
            {readable(
              repeat ? item.title.slice("เตือนซ้ำ:".length).trim() : item.title,
            )}
          </span>
          {item.body && (
            <span className="block whitespace-pre-line text-[13px] leading-relaxed text-muted-foreground">
              {readable(item.body)}
            </span>
          )}
        </span>
        {item.href && (
          <RiArrowRightSLine
            aria-hidden
            className="size-4 shrink-0 self-center text-muted-foreground/60 group-hover:text-foreground"
          />
        )}
      </button>
    </li>
  );
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const [filter, setFilter] = useState<(typeof filters)[number]>("ทั้งหมด");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const request = useRef(0);
  const load = useCallback(async (showSpinner = false) => {
    const id = ++request.current;
    setError("");
    if (showSpinner) setLoading(true);
    try {
      const res = await getNotifications();
      if (id !== request.current) return;
      setItems(res.items ?? []);
      setUnreadCount(res.unread_count ?? 0);
    } catch {
      if (id === request.current) setError("โหลดการแจ้งเตือนไม่สำเร็จ");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (open) {
      void load(true);
    }
  }, [open, load]);

  async function handleOpenItem(item: NotificationItem) {
    if (reading || markingAll) return;
    if (!item.read_at) {
      setReading(true);
      setError("");
      ++request.current;
      setLoading(false);
      try {
        await markNotificationRead(item.id);
      } catch {
        setError("บันทึกสถานะการอ่านไม่สำเร็จ");
        return;
      } finally {
        setReading(false);
      }
      setItems((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (item.href) {
      setOpen(false);
      router.push(item.href);
    }
  }

  async function handleMarkAllRead() {
    ++request.current;
    setLoading(false);
    setError("");
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((n) => ({ ...n, read_at: n.read_at ?? nowIso })),
      );
      setUnreadCount(0);
    } catch {
      setError("ทำเครื่องหมายว่าอ่านแล้วไม่สำเร็จ");
    } finally {
      setMarkingAll(false);
    }
  }

  const groups = new Map<string, NotificationItem[]>();
  const today = dateFmt.format(new Date());
  const yesterday = dateFmt.format(new Date(Date.now() - 86400000));
  for (const item of items) {
    if (filter === "ยังไม่อ่าน" && item.read_at) continue;
    if (filter === "ต้องติดตาม" && item.severity === "info") continue;
    const date = dateFmt.format(new Date(item.created_at));
    const heading =
      date === today ? "วันนี้" : date === yesterday ? "เมื่อวาน" : date;
    if (!groups.has(heading)) groups.set(heading, []);
    groups.get(heading)?.push(item);
  }
  return (
    <>
      <Button
        id="header-notifications-trigger"
        type="button"
        variant="ghost"
        size="icon"
        aria-label={
          unreadCount > 0 ? `การแจ้งเตือน (${unreadCount} ยังไม่อ่าน)` : "การแจ้งเตือน"
        }
        onClick={() => {
          setFilter("ทั้งหมด");
          setOpen(true);
        }}
        className="relative shrink-0 rounded-lg text-muted-foreground hover:bg-muted/70 hover:text-foreground"
      >
        <RiNotification3Line className="!size-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            id="header-notifications-badge"
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium leading-none text-primary-foreground tabular-nums"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          id="header-notifications-drawer"
          side="right"
          className="flex w-full flex-col gap-0 bg-card p-0 sm:max-w-[460px] [&>button:last-child]:right-3 [&>button:last-child]:top-3 [&>button:last-child]:grid [&>button:last-child]:size-9 [&>button:last-child]:place-items-center [&>button:last-child]:rounded-full [&>button:last-child]:bg-muted"
        >
          <SheetHeader className="shrink-0 space-y-3 border-b px-4 pb-3 pt-4 text-left sm:px-5">
            <div className="flex min-h-8 items-center justify-between gap-1 pr-10">
              <SheetTitle className="text-lg font-semibold">
                การแจ้งเตือน
              </SheetTitle>
              {unreadCount > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1 px-1.5 text-xs text-primary"
                  onClick={handleMarkAllRead}
                  disabled={reading || markingAll}
                >
                  {markingAll ? (
                    <RiLoader4Line className="size-4 animate-spin" />
                  ) : (
                    <RiCheckDoubleLine className="size-4" />
                  )}
                  อ่านทั้งหมด
                </Button>
              )}
            </div>
            <div
              role="group"
              aria-label="กรองการแจ้งเตือน"
              className="flex gap-1 rounded-xl bg-muted p-1"
            >
              {filters.map((f) => (
                <button
                  type="button"
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className="flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground transition-colors aria-pressed:bg-[#1f3123] aria-pressed:text-[#f0e3c2] sm:text-sm dark:aria-pressed:bg-[#364b34]"
                >
                  {f}
                  {f === "ยังไม่อ่าน" && unreadCount > 0 && (
                    <span className="rounded-full bg-current/10 px-1 text-xs tabular-nums">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </SheetHeader>
          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 border-b bg-destructive/5 px-4 py-2 text-sm"
            >
              <span>{error}</span>
              <Button size="sm" variant="ghost" onClick={() => void load(true)}>
                <RiRefreshLine className="mr-1 size-4" />
                โหลดใหม่
              </Button>
            </div>
          )}
          <div
            key={filter}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6"
            aria-busy={loading}
          >
            {loading && !items.length ? (
              <div
                role="status"
                aria-label="กำลังโหลดการแจ้งเตือน"
                className="space-y-6 p-5"
              >
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex animate-pulse gap-3">
                    <div className="size-10 rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/3 rounded bg-muted" />
                      <div className="h-4 rounded bg-muted" />
                      <div className="h-3 w-2/3 rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            ) : groups.size ? (
              [...groups].map(([heading, rows]) => (
                <section key={heading}>
                  <h3 className="sticky top-0 z-10 border-b bg-background px-5 py-2 text-xs font-medium text-muted-foreground">
                    {heading}
                  </h3>
                  <ul className="divide-y">
                    {rows.map((item) => (
                      <NotificationRow
                        key={item.id}
                        item={item}
                        disabled={reading || markingAll}
                        onOpen={() => void handleOpenItem(item)}
                      />
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              !error && (
                <div className="flex h-2/3 flex-col items-center justify-center gap-3 px-4 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-muted text-primary">
                    <RiNotification3Line className="size-6" />
                  </span>
                  <p className="font-medium">
                    {filter === "ยังไม่อ่าน"
                      ? unreadCount
                        ? "ไม่มีรายการที่ยังไม่อ่านใน 40 รายการล่าสุด"
                        : "อ่านครบแล้ว"
                      : filter === "ต้องติดตาม"
                        ? "ไม่มีรายการที่ต้องติดตาม"
                        : "ยังไม่มีการแจ้งเตือน"}
                  </p>
                  {filter !== "ทั้งหมด" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setFilter("ทั้งหมด")}
                    >
                      ดูทั้งหมด
                    </Button>
                  )}
                </div>
              )
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
