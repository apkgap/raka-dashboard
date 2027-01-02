"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
} from "react";
import { useAuthStore } from "@/stores/auth";
import { resolveAvatarUrl } from "@/lib/api/auth";
import Image from "next/image";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import Link from "next/link";
import {
  RiAddLine,
  RiAlertLine,
  RiCheckLine,
  RiCloseLine,
  RiSearchLine,
  RiBarChartBoxLine,
  RiShoppingBag3Line,
  RiLineChartLine,
  RiChat3Line,
  RiArrowRightUpLine,
  RiShieldCheckLine,
  RiDeleteBinLine,
  RiHistoryLine,
  RiImageAddLine,
  RiLoader4Line,
  RiMicLine,
  RiSendPlane2Line,
  RiStopCircleLine,
} from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { AssistantChart } from "@/components/assistant/assistant-chart";
import {
  confirmAssistantAction,
  deleteAssistantConversation,
  getAssistantConversation,
  getAssistantStatus,
  listAssistantConversations,
  sendAssistantChat,
  updateAssistantMessageActionState,
  type AssistantAudioInput,
  type AssistantChartData,
  type AssistantConversationSummary,
  type AssistantImageInput,
  type AssistantMessage,
  type AssistantPendingAction,
} from "@/lib/api/assistant";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type ChatEntry = {
  id: string;
  dbId?: number;
  role: "user" | "assistant";
  text: string;
  imagePreviewUrl?: string;
  toolCalls?: string[];
  pendingAction?: AssistantPendingAction;
  chart?: AssistantChartData;
  actionState?: "pending" | "confirmed" | "cancelled";
  confirmedHref?: string;
  confirmedSummary?: string;
};

const shortcuts = [
  {
    icon: RiShoppingBag3Line,
    title: "ร่างออเดอร์",
    hint: "จากแชทลูกค้า",
    prompt: "ช่วยร่างออเดอร์จากแชทนี้\n",
  },
  {
    icon: RiBarChartBoxLine,
    title: "สรุปยอดขาย",
    hint: "ยอดรวมเดือนนี้",
    prompt: "สรุปยอดขายเดือนนี้ให้หน่อย",
  },
  {
    icon: RiLineChartLine,
    title: "ดูแนวโน้ม",
    hint: "กราฟยอดขายรายเดือน",
    prompt: "ขอดูกราฟยอดขายรายเดือน",
  },
  {
    icon: RiChat3Line,
    title: "ติดตามลูกค้า",
    hint: "แชทที่ยังไม่ปิดการขาย",
    prompt: "ขอดูแชทที่ยังไม่ปิดการขายล่าสุด",
  },
  {
    icon: RiShieldCheckLine,
    title: "เช็กเลขพัสดุ",
    hint: "ออเดอร์ยังไม่กรอก tracking",
    prompt: "มีรายการไหนที่ยังไม่ได้กรอกเลข tracking ติดตามพัสดุของวันนี้กับเมื่อวานบ้าง",
  },
];

function formatMoney(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0 บาท";
  return `${num.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท`;
}

function DraftCard({
  action,
  state,
  canSeeMargin,
  busy,
  confirmedHref,
  confirmedSummary,
  onConfirm,
  onCancel,
}: {
  action: AssistantPendingAction;
  state: "pending" | "confirmed" | "cancelled";
  canSeeMargin: boolean;
  busy: boolean;
  confirmedHref?: string;
  confirmedSummary?: string;
  onConfirm: (overridePayload?: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const p = action.payload;
  const isPersonal = Boolean(p.is_personal);
  const trackingItems = Array.isArray(p.items)
    ? (p.items as Array<Record<string, unknown>>)
    : [];
  const [trackingMap, setTrackingMap] = useState<Record<string, string>>({});
  const filledTrackingUpdates =
    action.type === "update_tracking"
      ? trackingItems
          .map((item) => {
            const oid = Number(item.order_id ?? 0);
            const tracking = (trackingMap[String(oid)] ?? "").trim();
            return {
              order_id: oid,
              order_no: String(item.order_no ?? ""),
              tracking_no: tracking,
            };
          })
          .filter((u) => u.order_id > 0 && u.tracking_no !== "")
      : [];

  return (
    <Card
      id="assistant-draft-card"
      className={cn(
        "mt-2 border-primary/35 bg-primary/5",
        state === "confirmed" && "border-emerald-500/40 bg-emerald-500/10",
        state === "cancelled" && "border-border bg-muted/40 opacity-75",
      )}
    >
      <CardContent className="space-y-3 p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-foreground">
              {action.title}
            </span>
            {isPersonal && (
              <Badge
                variant="outline"
                className="border-amber-600/40 bg-amber-500/10 px-1.5 py-0 text-[10px] font-normal text-amber-800 dark:text-amber-300"
              >
                บัญชีส่วนตัว
              </Badge>
            )}
          </div>
          {state === "confirmed" && (
            <Badge variant="success" className="gap-1">
              <RiCheckLine className="h-3 w-3" /> บันทึกแล้ว
            </Badge>
          )}
          {state === "cancelled" && (
            <Badge variant="outline" className="text-muted-foreground">
              ยกเลิกแล้ว
            </Badge>
          )}
        </div>

        {action.type === "create_order" && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border bg-card/80 p-2.5">
            <span className="text-muted-foreground">ลูกค้า</span>
            <span className="text-right font-medium">
              {String(p.customer_name ?? "-")}
            </span>
            <span className="text-muted-foreground">สินค้า</span>
            <span className="text-right font-medium">
              {String(p.product_name ?? "-")} × {String(p.qty ?? 1)}
            </span>
            <span className="text-muted-foreground">ราคาขาย</span>
            <span className="text-right tabular-nums">
              {formatMoney(p.unit_price_baht)}
            </span>
            {canSeeMargin && p.unit_cost_baht !== undefined && (
              <>
                <span className="text-muted-foreground">ต้นทุน</span>
                <span className="text-right tabular-nums">
                  {formatMoney(p.unit_cost_baht)}
                </span>
              </>
            )}
            <span className="text-muted-foreground">ค่าส่งจริง / ลูกค้าจ่าย</span>
            <span className="text-right tabular-nums">
              {formatMoney(p.shipping_actual_baht)} /{" "}
              {formatMoney(p.shipping_paid_baht)}
            </span>
            <span className="text-muted-foreground">ยอดสุทธิ / ชำระแล้ว</span>
            <span className="text-right font-semibold tabular-nums">
              {formatMoney(p.net_total_baht)} / {formatMoney(p.paid_baht)}
            </span>
            {canSeeMargin && p.estimated_profit_baht !== undefined && (
              <>
                <span className="text-muted-foreground">กำไรสุทธิโดยประมาณ</span>
                <span className="text-right font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatMoney(p.estimated_profit_baht)}
                </span>
              </>
            )}
            {p.price_grade || p.talk_grade || p.urgency_grade ? (
              <>
                <span className="text-muted-foreground">เกรดลูกค้า</span>
                <span className="text-right font-mono">
                  ราคา {String(p.price_grade ?? "-")} · คุย{" "}
                  {String(p.talk_grade ?? "-")} · ใจร้อน{" "}
                  {String(p.urgency_grade ?? "-")}
                </span>
              </>
            ) : null}
            <span className="text-muted-foreground">วันที่ขาย</span>
            <span className="text-right tabular-nums">
              {String(p.sale_date ?? "-")}
            </span>
            {p.notes ? (
              <>
                <span className="text-muted-foreground">หมายเหตุ</span>
                <span className="text-right">{String(p.notes)}</span>
              </>
            ) : null}
          </div>
        )}

        {action.type === "create_product" && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border bg-card/80 p-2.5">
            <span className="text-muted-foreground">ชื่อสินค้า</span>
            <span className="text-right font-medium">
              {String(p.name ?? "-")}
            </span>
            {p.sku ? (
              <>
                <span className="text-muted-foreground">SKU</span>
                <span className="text-right font-mono">{String(p.sku)}</span>
              </>
            ) : null}
            <span className="text-muted-foreground">ราคาขาย</span>
            <span className="text-right tabular-nums">
              {formatMoney(p.price_baht)}
            </span>
            {canSeeMargin && p.cost_baht !== undefined && (
              <>
                <span className="text-muted-foreground">ต้นทุน</span>
                <span className="text-right tabular-nums">
                  {formatMoney(p.cost_baht)}
                </span>
              </>
            )}
          </div>
        )}

        {action.type === "update_order" && (
          <div className="space-y-2 rounded-md border bg-card/80 p-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">ออเดอร์</span>
              <span className="font-mono font-medium">
                {String(p.order_no ?? `#${String(p.order_id ?? "-")}`)}
              </span>
            </div>

            {Array.isArray(p.changes) && p.changes.length > 0 ? (
              <div className="divide-y rounded border border-border/70 bg-background/60">
                {(
                  p.changes as Array<{
                    field?: string;
                    label?: string;
                    before?: string;
                    after?: string;
                  }>
                ).map((ch, idx) => (
                  <div
                    key={`${ch.field ?? idx}-${idx}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-0.5 px-2.5 py-1.5 text-[11px] sm:grid-cols-[120px_minmax(0,1fr)]"
                  >
                    <span className="font-medium text-muted-foreground">
                      {ch.label ?? ch.field ?? "รายการ"}
                    </span>
                    <span className="text-right [overflow-wrap:anywhere]">
                      <span className="text-muted-foreground line-through">
                        {ch.before ?? "-"}
                      </span>
                      <span className="mx-1.5 text-muted-foreground">→</span>
                      <span className="font-medium text-foreground">
                        {ch.after ?? "-"}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                ไม่มีฟิลด์ที่เปลี่ยนแปลงจากค่าเดิม
              </p>
            )}

            {(p.net_total_baht !== undefined ||
              (canSeeMargin && p.estimated_profit_baht !== undefined)) && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-[11px]">
                {p.net_total_baht !== undefined && (
                  <>
                    <span className="text-muted-foreground">
                      ยอดสุทธิหลังแก้ไข
                    </span>
                    <span className="text-right font-semibold tabular-nums">
                      {formatMoney(p.net_total_baht)}
                    </span>
                  </>
                )}
                {canSeeMargin && p.estimated_profit_baht !== undefined && (
                  <>
                    <span className="text-muted-foreground">
                      กำไรสุทธิโดยประมาณ
                    </span>
                    <span
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        Number(p.estimated_profit_baht) < 0
                          ? "text-destructive"
                          : "text-emerald-700 dark:text-emerald-400",
                      )}
                    >
                      {formatMoney(p.estimated_profit_baht)}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {action.type === "update_tracking" && (
          <div className="space-y-2 rounded-md border bg-card/80 p-2.5">
            <p className="text-[11px] text-muted-foreground">{action.summary}</p>
            <div className="space-y-2">
              {trackingItems.map((item) => {
                const oid = String(item.order_id ?? "");
                const orderNo = String(item.order_no ?? `#${oid}`);
                return (
                  <div
                    key={oid}
                    className="flex flex-col gap-1.5 rounded-md border border-border/70 bg-muted/20 p-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/orders/${orderNo}`}
                        className="font-mono text-xs font-medium text-primary underline underline-offset-2"
                      >
                        {orderNo}
                      </Link>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {String(item.customer_name ?? "-")} ·{" "}
                        {String(item.sale_day ?? "-")} ·{" "}
                        {String(item.delivery_method ?? "parcel")}
                      </p>
                    </div>
                    <Input
                      id={`assistant-tracking-input-${oid}`}
                      aria-label={`เลข Tracking ของ ${orderNo}`}
                      value={trackingMap[oid] ?? ""}
                      disabled={busy || state !== "pending"}
                      onChange={(e) =>
                        setTrackingMap((prev) => ({
                          ...prev,
                          [oid]: e.target.value,
                        }))
                      }
                      placeholder="กรอกเลข Tracking..."
                      className="h-8 text-xs font-mono sm:w-48"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {Array.isArray(p.warnings) && p.warnings.length > 0 && (
          <div
            id="assistant-draft-warnings"
            role="alert"
            className="space-y-1 rounded-md border border-amber-600/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200"
          >
            <p className="flex items-center gap-1.5 font-medium">
              <RiAlertLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
              จุดที่ควรตรวจสอบก่อนยืนยัน
            </p>
            <ul className="list-disc space-y-0.5 pl-4">
              {p.warnings.map((w, i) => (
                <li key={i}>{String(w)}</li>
              ))}
            </ul>
          </div>
        )}

        {state === "pending" && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onCancel}
            >
              <RiCloseLine className="mr-1 h-3.5 w-3.5" />
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                busy ||
                (action.type === "update_tracking" &&
                  filledTrackingUpdates.length === 0)
              }
              onClick={() => {
                if (action.type === "update_tracking") {
                  onConfirm({ ...p, updates: filledTrackingUpdates });
                } else {
                  onConfirm();
                }
              }}
            >
              {busy ? (
                <RiLoader4Line className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RiCheckLine className="mr-1 h-3.5 w-3.5" />
              )}
              {action.type === "update_tracking" &&
              filledTrackingUpdates.length > 0
                ? `ยืนยันบันทึก (${filledTrackingUpdates.length})`
                : "ยืนยันบันทึก"}
            </Button>
          </div>
        )}

        {state === "confirmed" && confirmedSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-emerald-800 dark:text-emerald-300">
            <span>{confirmedSummary}</span>
            {confirmedHref && (
              <Link
                href={confirmedHref}
                className="font-medium underline underline-offset-4"
              >
                เปิดดูรายการ →
              </Link>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AitaAvatar({ className }: { className?: string }) {
  return (
    <Image
      src="/aita.webp"
      alt=""
      width={160}
      height={160}
      unoptimized
      className={cn(
        "size-8 shrink-0 rounded-full object-cover ring-1 ring-foreground/10 sm:size-9",
        className,
      )}
    />
  );
}

function MyAvatar() {
  const user = useAuthStore((state) => state.user);
  const photo = resolveAvatarUrl(user?.avatar_url);
  const [failed, setFailed] = useState("");
  const initial = Array.from(
    user?.display_name?.trim() || user?.email || "R",
  )[0].toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[#1f3123] text-sm font-semibold text-[#f0e3c2] ring-1 ring-foreground/10 sm:size-9"
    >
      {photo && failed !== photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          onError={() => setFailed(photo)}
          className="size-full object-cover"
        />
      ) : (
        initial
      )}
    </span>
  );
}

export function AssistantPanel({ compact = false }: { compact?: boolean }) {
  const canSeeMargin = useCanSeeMargin();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [modelName, setModelName] = useState("");
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [conversations, setConversations] = useState<
    AssistantConversationSummary[]
  >([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [deletingConvId, setDeletingConvId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{
    mimeType: string;
    base64: string;
    previewUrl: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const locked =
    busy ||
    loadingConv ||
    recording ||
    confirmBusyId !== null ||
    deletingConvId !== null;
  const history = conversations.filter((c) =>
    (c.title || "แชทไม่มีชื่อ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    const el = field.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
  }, [input]);

  async function refreshConversations() {
    try {
      const res = await listAssistantConversations();
      setConversations(res.conversations ?? []);
    } catch {
      // Ignore silent history fetch error; chat still works.
    }
  }

  function syncChatUrl(convId: number | null) {
    if (compact || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (convId && convId > 0) {
      url.searchParams.set("chat", String(convId));
    } else {
      url.searchParams.delete("chat");
    }
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }

  useEffect(() => {
    void getAssistantStatus()
      .then((res) => {
        setConfigured(res.configured);
        setModelName(
          res.provider && res.provider !== "gemini"
            ? `${res.provider} · ${res.model}`
            : res.model,
        );
      })
      .catch(() => setConfigured(false));
    void refreshConversations();

    if (!compact && typeof window !== "undefined") {
      const chatParam = new URLSearchParams(window.location.search).get("chat");
      const parsedId = chatParam ? Number(chatParam) : NaN;
      if (Number.isInteger(parsedId) && parsedId > 0) {
        void openConversation(parsedId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startNewChat() {
    setInput("");
    setQuery("");
    setActiveConvId(null);
    setEntries([]);
    setError(null);
    setHistoryOpen(false);
    syncChatUrl(null);
  }

  async function openConversation(id: number) {
    setLoadingConv(true);
    setError(null);
    try {
      const res = await getAssistantConversation(id);
      setInput("");
      setActiveConvId(res.conversation.id);
      syncChatUrl(res.conversation.id);
      const loaded: ChatEntry[] = (res.messages ?? []).map((m) => ({
        id: `db-${m.id}`,
        dbId: m.id,
        role: m.role,
        text: m.text,
        toolCalls: m.tool_calls_used,
        pendingAction: m.pending_action,
        chart: m.chart,
        actionState: m.action_state,
        confirmedHref: m.confirmed_href,
        confirmedSummary: m.confirmed_summary,
      }));
      setEntries(loaded);
      setHistoryOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดประวัติแชทไม่สำเร็จ");
    } finally {
      setLoadingConv(false);
    }
  }

  async function handleDeleteConversation(id: number) {
    if (!window.confirm("ลบแชทนี้จากประวัติ? เมื่อลบแล้วจะเรียกคืนไม่ได้")) return;
    setDeletingConvId(id);
    setError(null);
    try {
      await deleteAssistantConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        startNewChat();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "ลบประวัติแชทไม่สำเร็จ");
    } finally {
      setDeletingConvId(null);
    }
  }

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [entries, busy]);

  async function compressAndAttachImage(file: File) {
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("อ่านไฟล์รูปไม่สำเร็จ"));
        reader.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("ไฟล์รูปไม่ถูกต้อง"));
        el.src = dataUrl;
      });
      const maxDim = 1280;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("เบราว์เซอร์ไม่รองรับการย่อรูป");
      ctx.drawImage(img, 0, 0, width, height);
      const outUrl = canvas.toDataURL("image/jpeg", 0.82);
      const base64 = outUrl.includes(",") ? outUrl.split(",")[1] : "";
      if (!base64) throw new Error("แปลงรูปไม่สำเร็จ");
      setAttachedImage({ mimeType: "image/jpeg", base64, previewUrl: outUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "แนบรูปไม่สำเร็จ");
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file && file.type.startsWith("image/")) {
      void compressAndAttachImage(file);
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void compressAndAttachImage(file);
          return;
        }
      }
    }
  }

  async function sendToAssistant(
    userText: string,
    audio?: AssistantAudioInput,
    image?: AssistantImageInput,
  ) {
    const label =
      userText.trim() ||
      (audio ? "ข้อความเสียง" : image ? "แนบรูปแชท/สลิปให้ AI อ่าน" : "");
    if (!label) return;

    const previewForBubble = image ? attachedImage?.previewUrl : undefined;
    const userEntry: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      text: label,
      imagePreviewUrl: previewForBubble,
    };
    const nextHistory = [...entries, userEntry];
    setEntries(nextHistory);
    setInput("");
    setAttachedImage(null);
    setError(null);
    setBusy(true);

    try {
      const apiMessages: AssistantMessage[] = nextHistory
        .filter((e) => !(audio && e.id === userEntry.id))
        .map((e) => ({ role: e.role, text: e.text }));

      const res = await sendAssistantChat(apiMessages, audio, activeConvId, image);
      if (res.conversation_id) {
        setActiveConvId(res.conversation_id);
        syncChatUrl(res.conversation_id);
      }
      setEntries((prev) => [
        ...prev.map((item) =>
          item.id === userEntry.id && res.user_message_id
            ? { ...item, dbId: res.user_message_id }
            : item,
        ),
        {
          id: res.assistant_message_id
            ? `db-${res.assistant_message_id}`
            : `a-${Date.now()}`,
          dbId: res.assistant_message_id,
          role: "assistant",
          text: res.reply,
          toolCalls: res.tool_calls_used,
          pendingAction: res.pending_action,
          chart: res.chart,
          actionState: res.pending_action ? "pending" : undefined,
        },
      ]);
      void refreshConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งข้อความไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (locked || configured !== true || (!input.trim() && !attachedImage)) return;
    const imgPayload = attachedImage
      ? { mime_type: attachedImage.mimeType, data_base64: attachedImage.base64 }
      : undefined;
    void sendToAssistant(input, undefined, imgPayload);
  }

  async function toggleRecording() {
    if (recording) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      setRecording(false);
      return;
    }
    setError(null);

    if (typeof window === "undefined") return;
    if (!window.isSecureContext) {
      setError("เบราว์เซอร์บล็อกไมโครโฟนบน HTTP — กรุณาเปิดผ่าน HTTPS หรือ http://localhost:3100");
      return;
    }

    // Prefer live browser Speech-to-Text (th-TH) so voice works across ALL providers.
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
        onerror: ((ev: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
        onerror: ((ev: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (SpeechRec) {
      // Request mic permission via getUserMedia first so browsers reliably show
      // the native "Allow Microphone" popup instead of failing with not-allowed.
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const permStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          permStream.getTracks().forEach((t) => t.stop());
        } catch (err) {
          const name = err instanceof Error ? err.name : "";
          if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            setError(
              "เบราว์เซอร์บล็อกไมโครโฟนอยู่ (กดอนุญาตผ่านโค้ดแทนไม่ได้ตามระบบความปลอดภัย) — กดไอคอนตั้งค่าข้างช่อง URL แล้วเปลี่ยน Microphone เป็น Allow แล้วลองกดไมค์อีกครั้งครับ",
            );
          } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
            setError("ไม่พบไมโครโฟนบนอุปกรณ์นี้ กรุณาตรวจสอบการเชื่อมต่อไมค์");
          } else {
            setError("ไม่สามารถเปิดไมโครโฟนได้ กรุณาตรวจสอบสิทธิ์ไมค์ในเบราว์เซอร์");
          }
          return;
        }
      }

      try {
        const rec = new SpeechRec();
        const baseText = input.trim() ? `${input.trim()} ` : "";
        rec.lang = "th-TH";
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (ev) => {
          let finalText = "";
          let interimText = "";
          for (let i = 0; i < ev.results.length; i += 1) {
            const chunk = ev.results[i][0]?.transcript ?? "";
            if (ev.results[i].isFinal) {
              finalText += chunk;
            } else {
              interimText += chunk;
            }
          }
          const spoken = `${finalText}${interimText}`.trim();
          setInput(`${baseText}${spoken}`);
        };
        rec.onerror = (ev) => {
          recognitionRef.current = null;
          setRecording(false);
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            setError("ยังไม่ได้อนุญาตสิทธิ์ไมโครโฟน — กดไอคอนรูปแม่กุญแจ/ตั้งค่าข้างช่อง URL แล้วเลือก Allow Microphone");
          } else if (ev.error === "audio-capture") {
            setError("ไม่พบไมโครโฟนบนอุปกรณ์นี้ กรุณาตรวจสอบการเชื่อมต่อไมค์");
          } else if (ev.error !== "aborted" && ev.error !== "no-speech") {
            setError(`ไม่สามารถรับเสียงได้ (${ev.error})`);
          }
        };
        rec.onend = () => {
          recognitionRef.current = null;
          setRecording(false);
          field.current?.focus();
        };
        recognitionRef.current = rec;
        rec.start();
        setRecording(true);
        return;
      } catch {
        recognitionRef.current = null;
      }
    }

    // Fallback to MediaRecorder direct audio (Gemini).
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("เบราว์เซอร์นี้ไม่รองรับการอัดเสียง กรุณาใช้ Chrome, Edge หรือ Safari เวอร์ชันล่าสุด");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const finalMime = recorder.mimeType || mimeType || "audio/webm";
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result ?? "");
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
          if (base64) {
            void sendToAssistant("", {
              mime_type: finalMime,
              data_base64: base64,
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("ยังไม่ได้อนุญาตสิทธิ์ไมโครโฟน — กดตั้งค่าข้างช่อง URL แล้วเลือก Allow Microphone");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError("ไม่พบไมโครโฟนบนอุปกรณ์นี้ กรุณาตรวจสอบการเชื่อมต่อไมค์");
      } else {
        setError("ไม่สามารถเปิดไมโครโฟนได้ กรุณาตรวจสอบสิทธิ์ไมค์ในเบราว์เซอร์");
      }
    }
  }

  async function handleConfirm(
    entry: ChatEntry,
    overridePayload?: Record<string, unknown>,
  ) {
    if (!entry.pendingAction) return;
    setConfirmBusyId(entry.id);
    setError(null);
    try {
      const actionToSend = overridePayload
        ? { type: entry.pendingAction.type, payload: overridePayload }
        : entry.pendingAction;
      const res = await confirmAssistantAction(actionToSend, entry.dbId);
      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                actionState: "confirmed",
                confirmedHref: res.href,
                confirmedSummary: res.summary,
              }
            : item,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "ยืนยันรายการไม่สำเร็จ");
    } finally {
      setConfirmBusyId(null);
    }
  }

  function handleCancel(entryId: string) {
    const target = entries.find((item) => item.id === entryId);
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entryId ? { ...item, actionState: "cancelled" } : item,
      ),
    );
    if (target?.dbId) {
      void updateAssistantMessageActionState(target.dbId, "cancelled").catch(
        () => {},
      );
    }
  }

  const historyList = (
    <div className="flex h-full flex-col">
      <div className="space-y-4 p-4">
        <Button
          disabled={locked}
          onClick={startNewChat}
          className="w-full gap-2 bg-[#1F3123] text-[#F0E3C2] hover:bg-[#2c4733] dark:bg-[#30452d]"
        >
          <RiAddLine className="size-4" />
          แชทใหม่
        </Button>
        <label className="flex items-center gap-2 rounded-lg border bg-card px-3 text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
          <RiSearchLine className="size-4" />
          <input
            type="search"
            aria-label="ค้นหาชื่อแชท"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อแชท"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
          />
        </label>
        <h2 className="text-xs font-medium text-muted-foreground">
          ประวัติแชท · {history.length}
        </h2>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {!history.length ? (
          <div className="px-3 py-8 text-center text-sm text-muted-foreground">
            <RiChat3Line className="mx-auto mb-2 size-6 opacity-60" />
            {query ? "ไม่พบชื่อแชทที่ตรงกัน" : "ยังไม่มีประวัติแชท"}
          </div>
        ) : (
          history.map((conv) => {
            const active = conv.id === activeConvId;
            return (
              <div
                key={conv.id}
                className={cn(
                  "group flex items-start justify-between gap-1 rounded-lg px-3 py-2.5 text-left transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-accent/70 text-foreground",
                )}
              >
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => void openConversation(conv.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-medium">
                    {conv.title || "แชทไม่มีชื่อ"}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                    {formatDateTime(conv.updated_at)} · {conv.message_count}{" "}
                    ข้อความ
                  </p>
                </button>
                <button
                  type="button"
                  aria-label="ลบแชทนี้"
                  disabled={locked}
                  onClick={() => void handleDeleteConversation(conv.id)}
                  className="mt-0.5 shrink-0 rounded p-2 text-muted-foreground opacity-70 hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
                >
                  {deletingConvId === conv.id ? (
                    <RiLoader4Line className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RiDeleteBinLine className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div
      id="assistant-panel"
      className={cn(
        "relative flex overflow-hidden rounded-xl border bg-card",
        compact
          ? "h-full rounded-none border-0"
          : "h-[calc(100dvh-5.5rem)] md:h-[calc(100dvh-6.5rem)] lg:h-[calc(100dvh-7rem)]",
      )}
    >
      {!compact && (
        <aside className="hidden w-60 shrink-0 border-r bg-muted/40 lg:block xl:w-64">
          {historyList}
        </aside>
      )}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-80 max-w-[90vw] p-0 pt-10">
          {historyList}
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b px-3 py-3 sm:px-5">
          <Button
            variant="outline"
            size="icon"
            className={cn("size-9 shrink-0", !compact && "lg:hidden")}
            aria-label="ประวัติแชท"
            onClick={() => setHistoryOpen(true)}
          >
            <RiHistoryLine className="size-4" />
          </Button>
          <div className="relative shrink-0">
            <AitaAvatar className="size-10 sm:size-11" />
            {configured && (
              <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-card bg-[#5e956a]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-base font-semibold">ไอต้า</span>
              <span className="truncate text-xs text-muted-foreground">
                ผู้ช่วย AI
              </span>
            </div>
            <p
              className="truncate text-xs text-muted-foreground"
              title={modelName}
            >
              {busy
                ? "กำลังพิมพ์…"
                : configured === null
                  ? "กำลังเชื่อมต่อ…"
                  : configured
                    ? "พร้อมใช้งาน"
                    : "ยังไม่พร้อมใช้งาน"}
            </p>
          </div>
          {activeConvId && (
            <span className="hidden max-w-[45%] truncate text-sm text-muted-foreground sm:block">
              {conversations.find((c) => c.id === activeConvId)?.title}
            </span>
          )}
          <Button
            disabled={locked}
            size="icon"
            variant="outline"
            className={cn("size-9 shrink-0", !compact && "lg:hidden")}
            aria-label="แชทใหม่"
            onClick={startNewChat}
          >
            <RiAddLine className="size-5" />
          </Button>
        </div>
        {configured === false && (
          <p className="border-b bg-muted px-4 py-3 text-center text-sm">
            ผู้ช่วยยังไม่พร้อมใช้งาน{" "}
            <Link
              className="font-medium underline underline-offset-4"
              href="/settings?tab=assistant"
            >
              ตรวจสอบการตั้งค่า
            </Link>
          </p>
        )}
        <div
          ref={logRef}
          role="log"
          aria-label="ข้อความ"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {loadingConv ? (
            <div
              className="mx-auto max-w-2xl animate-pulse space-y-4 p-5"
              role="status"
              aria-label="กำลังโหลดแชท"
            >
              <div className="ml-auto h-12 w-2/3 rounded-xl bg-muted" />
              <div className="h-24 w-4/5 rounded-xl bg-muted" />
            </div>
          ) : !entries.length ? (
            <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center px-3 py-5 text-center sm:px-6 [@media(max-height:700px)]:py-2">
              <AitaAvatar className="mb-4 size-16 sm:size-20 [@media(max-height:700px)]:hidden" />
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                ให้ไอต้าช่วยอะไรดีครับ?
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                เลือกงานด้านล่าง หรือพิมพ์คำถามได้เลย
              </p>
              <div className="mt-6 grid w-full grid-cols-2 gap-2 text-left sm:gap-3 [@media(max-height:700px)]:mt-3">
                {shortcuts.map(({ icon: Icon, title, hint, prompt }) => (
                  <button
                    key={title}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      setInput(prompt);
                      field.current?.focus();
                    }}
                    className="group relative flex flex-col gap-2 rounded-xl border bg-background/40 p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
                  >
                    <Icon className="size-5 text-primary" />
                    <RiArrowRightUpLine className="absolute right-3 top-3 size-4 text-muted-foreground/60 group-hover:text-primary" />
                    <span className="text-sm font-medium">
                      {title}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {hint}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5 p-4 [overflow-wrap:anywhere] sm:p-6">
              {entries.map((entry) => (
                <div key={entry.id} className="space-y-2">
                  <div
                    className={cn(
                      "flex items-start gap-2 sm:gap-3",
                      entry.role === "user" && "flex-row-reverse",
                    )}
                  >
                    {entry.role === "user" ? <MyAvatar /> : <AitaAvatar />}
                    <div
                      className={cn(
                        "flex min-w-0 max-w-[calc(100%-2.5rem)] flex-col gap-1 sm:max-w-[80%]",
                        entry.role === "user" ? "items-end" : "items-start",
                      )}
                    >
                      <span className="px-1 text-xs font-medium text-muted-foreground">
                        {entry.role === "user" ? "คุณ" : "ไอต้า"}
                      </span>
                      <div
                        className={cn(
                          "max-w-full whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                          entry.role === "user"
                            ? "rounded-tr-sm bg-[#1f3827] text-[#fff8e8] dark:bg-[#304b38]"
                            : "rounded-tl-sm border bg-muted/50 text-foreground",
                        )}
                      >
                        {entry.imagePreviewUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={entry.imagePreviewUrl}
                            alt="รูปที่ส่ง"
                            className="mb-2 max-h-60 w-auto rounded-lg border border-white/20 object-contain"
                          />
                        )}
                        {entry.text}
                      </div>
                    </div>
                  </div>
                  {entry.chart && (
                    <div className="w-full max-w-[98%] sm:max-w-[90%]">
                      <AssistantChart chart={entry.chart} />
                    </div>
                  )}
                  {entry.pendingAction && (
                    <div className="w-full max-w-[95%] sm:max-w-[85%]">
                      <DraftCard
                        action={entry.pendingAction}
                        state={entry.actionState ?? "pending"}
                        canSeeMargin={canSeeMargin}
                        busy={confirmBusyId === entry.id}
                        confirmedHref={entry.confirmedHref}
                        confirmedSummary={entry.confirmedSummary}
                        onConfirm={(overridePayload) =>
                          void handleConfirm(entry, overridePayload)
                        }
                        onCancel={() => handleCancel(entry.id)}
                      />
                    </div>
                  )}
                </div>
              ))}

              {busy && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <AitaAvatar />
                  <span
                    role="status"
                    className="flex items-center gap-1 rounded-2xl rounded-tl-sm border bg-muted/50 px-4 py-3"
                  >
                    <span className="sr-only">ไอต้ากำลังพิมพ์</span>
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="size-1.5 rounded-full bg-muted-foreground motion-safe:animate-bounce"
                        style={{ animationDelay: i * 120 + "ms" }}
                      />
                    ))}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="border-t bg-destructive/10 px-4 py-2 text-xs text-destructive"
          >
            {error}
          </p>
        )}

        <form
          onSubmit={handleSubmit}
          className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-3 pb-3 pt-2 sm:px-6 sm:pb-4"
        >
          {attachedImage && (
            <div className="flex items-center gap-2 rounded-xl border bg-muted/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={attachedImage.previewUrl}
                alt="รูปที่แนบ"
                className="h-14 w-14 rounded-md border object-cover"
              />
              <span className="flex-1 text-xs text-muted-foreground">
                พร้อมส่งรูปแชท/สลิปให้ AI อ่าน
              </span>
              <button
                type="button"
                aria-label="เอารูปออก"
                onClick={() => setAttachedImage(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <RiCloseLine className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-1 rounded-2xl border bg-background/60 p-2 shadow-sm focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              id="assistant-image-btn"
              type="button"
              variant="ghost"
              size="icon"
              disabled={locked}
              onClick={() => fileInputRef.current?.click()}
              aria-label="แนบรูปแชทหรือสลิป"
              title="แนบรูปแชทหรือสลิป (หรือวาง Ctrl+V)"
              className="h-10 w-10 shrink-0"
            >
              <RiImageAddLine className="h-5 w-5" />
            </Button>
            <Button
              id="assistant-mic-btn"
              type="button"
              variant={recording ? "destructive" : "ghost"}
              size="icon"
              disabled={
                !recording &&
                (busy ||
                  loadingConv ||
                  confirmBusyId !== null ||
                  deletingConvId !== null)
              }
              onClick={() => void toggleRecording()}
              aria-label={recording ? "หยุดรับเสียง" : "พูดสั่งงานด้วยไมโครโฟน"}
              className="h-10 w-10 shrink-0"
            >
              {recording ? (
                <RiStopCircleLine className="h-5 w-5 animate-pulse" />
              ) : (
                <RiMicLine className="h-5 w-5" />
              )}
            </Button>
            <textarea
              id="assistant-input"
              ref={field}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={1}
              aria-label="ข้อความถึงผู้ช่วย"
              placeholder="คุยกับไอต้า…"
              className="max-h-32 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-base leading-6 outline-none sm:text-sm sm:leading-6"
            />
            <Button
              id="assistant-send-btn"
              type="submit"
              size="icon"
              disabled={
                locked ||
                configured !== true ||
                (!input.trim() && !attachedImage)
              }
              aria-label="ส่งข้อความ"
              className="h-10 w-10 shrink-0"
            >
              <RiSendPlane2Line className="h-4 w-4" />
            </Button>
          </div>
          <p
            className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"
            role="status"
          >
            <RiShieldCheckLine className="size-4 shrink-0" />
            {recording
              ? "กำลังฟังเสียงภาษาไทย... พูดเสร็จแล้วกดหยุด"
              : "คุณต้องยืนยันก่อนบันทึกทุกครั้ง"}
          </p>
        </form>
      </div>
    </div>
  );
}
