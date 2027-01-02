"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RiCalendarLine,
  RiCheckDoubleLine,
  RiInformationLine,
  RiLoader4Line,
  RiMoneyDollarCircleLine,
  RiNotification3Line,
  RiShoppingCartLine,
} from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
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
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function iconForType(type: NotificationType) {
  switch (type) {
    case "calendar":
      return RiCalendarLine;
    case "order":
      return RiShoppingCartLine;
    case "payment":
      return RiMoneyDollarCircleLine;
    default:
      return RiInformationLine;
  }
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await getNotifications();
      setItems(res.items ?? []);
      setUnreadCount(res.unread_count ?? 0);
    } catch {
      // Silent background poll failure; keep existing state.
    } finally {
      if (showSpinner) setLoading(false);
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
    if (!item.read_at) {
      setItems((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void markNotificationRead(item.id).catch(() => {});
    }
    setOpen(false);
    if (item.href) {
      router.push(item.href);
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? nowIso })));
      setUnreadCount(0);
    } catch {
      // Ignore transient error.
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <>
      <Button
        id="header-notifications-trigger"
        type="button"
        variant="ghost"
        size="icon"
        aria-label={unreadCount > 0 ? `การแจ้งเตือน (${unreadCount} ยังไม่อ่าน)` : "การแจ้งเตือน"}
        onClick={() => setOpen(true)}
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
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b px-4 py-3.5 pr-12">
            <div className="flex items-center gap-2">
              <SheetTitle className="text-base font-medium">การแจ้งเตือน</SheetTitle>
              {unreadCount > 0 && (
                <Badge variant="outline" className="text-[11px] font-normal tabular-nums">
                  ใหม่ {unreadCount}
                </Badge>
              )}
            </div>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={markingAll}
                onClick={() => void handleMarkAllRead()}
                className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <RiCheckDoubleLine className="h-3.5 w-3.5" aria-hidden />
                อ่านทั้งหมดแล้ว
              </Button>
            )}
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
                กำลังโหลดการแจ้งเตือน...
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-sm text-muted-foreground">
                <RiNotification3Line className="h-8 w-8 opacity-40" aria-hidden />
                <p>ยังไม่มีการแจ้งเตือนในตอนนี้</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {items.map((item) => {
                  const Icon = iconForType(item.type);
                  const unread = !item.read_at;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void handleOpenItem(item)}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent/60",
                          unread
                            ? "border-primary/30 bg-primary/5"
                            : "border-border bg-card opacity-80",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border",
                            item.severity === "danger"
                              ? "border-destructive/35 bg-destructive/10 text-destructive"
                              : item.severity === "warn"
                                ? "border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                : "border-primary/30 bg-primary/10 text-primary",
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn("text-sm leading-snug", unread ? "font-medium text-foreground" : "font-normal text-foreground")}>
                              {item.title}
                            </p>
                            {unread && (
                              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
                            )}
                          </div>
                          {item.body && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {item.body}
                            </p>
                          )}
                          <p className="pt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            {formatDateTime(item.created_at)}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
