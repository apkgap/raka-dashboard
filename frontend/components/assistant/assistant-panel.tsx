"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  RiAddLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiHistoryLine,
  RiLoader4Line,
  RiMicLine,
  RiSendPlane2Line,
  RiSparkling2Line,
  RiStopCircleLine,
} from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  toolCalls?: string[];
  pendingAction?: AssistantPendingAction;
  chart?: AssistantChartData;
  actionState?: "pending" | "confirmed" | "cancelled";
  confirmedHref?: string;
  confirmedSummary?: string;
};

const WELCOME_ENTRY: ChatEntry = {
  id: "welcome",
  role: "assistant",
  text: "สวัสดีครับ! วางข้อความแชทลูกค้า พิมพ์สั่งงาน หรือกดปุ่มไมค์พูดได้เลยครับ — ผมจะค้นหาสินค้า/ลูกค้าจริงในระบบแล้วสรุปเป็น **การ์ด Draft** ให้คุณกดยืนยันก่อนบันทึกทุกครั้ง",
};

const QUICK_PROMPTS = [
  "ขอดูกราฟยอดขายและกำไรรายเดือน",
  "สรุปยอดขายและกำไรเดือนนี้ให้หน่อย",
  "ขอดูแชทที่ไม่ปิดการขายล่าสุด",
  "มีออเดอร์ ATK N9 V2 สีดำ 1 ตัว ขาย 1,550 ต้นทุน 1,028 จ่ายครบแล้ว ส่ง Lalamove ลูกค้าชื่อ...",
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
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const p = action.payload;
  const isPersonal = Boolean(p.is_personal);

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
            <span className="text-sm font-semibold text-foreground">{action.title}</span>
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
            <span className="text-right font-medium">{String(p.customer_name ?? "-")}</span>
            <span className="text-muted-foreground">สินค้า</span>
            <span className="text-right font-medium">
              {String(p.product_name ?? "-")} × {String(p.qty ?? 1)}
            </span>
            <span className="text-muted-foreground">ราคาขาย</span>
            <span className="text-right tabular-nums">{formatMoney(p.unit_price_baht)}</span>
            {canSeeMargin && p.unit_cost_baht !== undefined && (
              <>
                <span className="text-muted-foreground">ต้นทุน</span>
                <span className="text-right tabular-nums">{formatMoney(p.unit_cost_baht)}</span>
              </>
            )}
            <span className="text-muted-foreground">ค่าส่งจริง / ลูกค้าจ่าย</span>
            <span className="text-right tabular-nums">
              {formatMoney(p.shipping_actual_baht)} / {formatMoney(p.shipping_paid_baht)}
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
            {(p.price_grade || p.talk_grade || p.urgency_grade) ? (
              <>
                <span className="text-muted-foreground">เกรดลูกค้า</span>
                <span className="text-right font-mono">
                  ราคา {String(p.price_grade ?? "-")} · คุย {String(p.talk_grade ?? "-")} · ใจร้อน{" "}
                  {String(p.urgency_grade ?? "-")}
                </span>
              </>
            ) : null}
            <span className="text-muted-foreground">วันที่ขาย</span>
            <span className="text-right tabular-nums">{String(p.sale_date ?? "-")}</span>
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
            <span className="text-right font-medium">{String(p.name ?? "-")}</span>
            {p.sku ? (
              <>
                <span className="text-muted-foreground">SKU</span>
                <span className="text-right font-mono">{String(p.sku)}</span>
              </>
            ) : null}
            <span className="text-muted-foreground">ราคาขาย</span>
            <span className="text-right tabular-nums">{formatMoney(p.price_baht)}</span>
            {canSeeMargin && p.cost_baht !== undefined && (
              <>
                <span className="text-muted-foreground">ต้นทุน</span>
                <span className="text-right tabular-nums">{formatMoney(p.cost_baht)}</span>
              </>
            )}
          </div>
        )}

        {action.type === "update_order" && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border bg-card/80 p-2.5">
            <span className="text-muted-foreground">ออเดอร์</span>
            <span className="text-right font-medium">
              #{String(p.order_id ?? "-")} {String(p.order_no ?? "")}
            </span>
            {p.status ? (
              <>
                <span className="text-muted-foreground">สถานะใหม่</span>
                <span className="text-right">{String(p.status)}</span>
              </>
            ) : null}
            {p.notes ? (
              <>
                <span className="text-muted-foreground">หมายเหตุใหม่</span>
                <span className="text-right">{String(p.notes)}</span>
              </>
            ) : null}
          </div>
        )}

        {state === "pending" && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancel}>
              <RiCloseLine className="mr-1 h-3.5 w-3.5" />
              ยกเลิก
            </Button>
            <Button type="button" size="sm" disabled={busy} onClick={onConfirm}>
              {busy ? (
                <RiLoader4Line className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RiCheckLine className="mr-1 h-3.5 w-3.5" />
              )}
              ยืนยันบันทึก
            </Button>
          </div>
        )}

        {state === "confirmed" && confirmedSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-emerald-800 dark:text-emerald-300">
            <span>{confirmedSummary}</span>
            {confirmedHref && (
              <Link href={confirmedHref} className="font-medium underline underline-offset-4">
                เปิดดูรายการ →
              </Link>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AssistantPanel({ compact = false }: { compact?: boolean }) {
  const canSeeMargin = useCanSeeMargin();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [modelName, setModelName] = useState("gemini-2.5-flash");
  const [entries, setEntries] = useState<ChatEntry[]>([WELCOME_ENTRY]);
  const [conversations, setConversations] = useState<AssistantConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [deletingConvId, setDeletingConvId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  async function refreshConversations() {
    try {
      const res = await listAssistantConversations();
      setConversations(res.conversations ?? []);
    } catch {
      // Ignore silent history fetch error; chat still works.
    }
  }

  useEffect(() => {
    void getAssistantStatus()
      .then((res) => {
        setConfigured(res.configured);
        setModelName(res.provider && res.provider !== "gemini" ? `${res.provider} · ${res.model}` : res.model);
      })
      .catch(() => setConfigured(false));
    void refreshConversations();
  }, []);

  function startNewChat() {
    setActiveConvId(null);
    setEntries([WELCOME_ENTRY]);
    setError(null);
    setHistoryOpen(false);
  }

  async function openConversation(id: number) {
    setLoadingConv(true);
    setError(null);
    try {
      const res = await getAssistantConversation(id);
      setActiveConvId(res.conversation.id);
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
      setEntries(loaded.length > 0 ? loaded : [WELCOME_ENTRY]);
      setHistoryOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดประวัติแชทไม่สำเร็จ");
    } finally {
      setLoadingConv(false);
    }
  }

  async function handleDeleteConversation(id: number) {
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
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries, busy]);

  async function sendToAssistant(userText: string, audio?: AssistantAudioInput) {
    const label = userText.trim() || (audio ? "🎤 ข้อความเสียง" : "");
    if (!label) return;

    const userEntry: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      text: label,
    };
    const nextHistory = [...entries, userEntry];
    setEntries(nextHistory);
    setInput("");
    setError(null);
    setBusy(true);

    try {
      const apiMessages: AssistantMessage[] = nextHistory
        .filter((e) => e.id !== "welcome" && !(audio && e.id === userEntry.id))
        .map((e) => ({ role: e.role, text: e.text }));

      const res = await sendAssistantChat(apiMessages, audio, activeConvId);
      if (res.conversation_id) {
        setActiveConvId(res.conversation_id);
      }
      setEntries((prev) => [
        ...prev.map((item) =>
          item.id === userEntry.id && res.user_message_id
            ? { ...item, dbId: res.user_message_id }
            : item,
        ),
        {
          id: res.assistant_message_id ? `db-${res.assistant_message_id}` : `a-${Date.now()}`,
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
    if (busy || !input.trim()) return;
    void sendToAssistant(input);
  }

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result ?? "");
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
          if (base64) {
            void sendToAssistant("", { mime_type: mimeType, data_base64: base64 });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("ไม่สามารถเปิดไมโครโฟนได้ กรุณาอนุญาตสิทธิ์ไมค์ในเบราว์เซอร์");
    }
  }

  async function handleConfirm(entry: ChatEntry) {
    if (!entry.pendingAction) return;
    setConfirmBusyId(entry.id);
    setError(null);
    try {
      const res = await confirmAssistantAction(entry.pendingAction, entry.dbId);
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
      void updateAssistantMessageActionState(target.dbId, "cancelled").catch(() => {});
    }
  }

  const historyList = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
        <span className="text-xs font-medium text-foreground">ประวัติแชท</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={startNewChat}
          className="h-7 gap-1 px-2 text-[11px]"
        >
          <RiAddLine className="h-3.5 w-3.5" />
          แชทใหม่
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            ยังไม่มีประวัติแชทที่บันทึกไว้
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeConvId;
            return (
              <div
                key={conv.id}
                className={cn(
                  "group flex items-start justify-between gap-1 rounded-md px-2 py-1.5 text-left transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-accent/70 text-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => void openConversation(conv.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-normal">{conv.title || "แชทไม่มีชื่อ"}</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                    {formatDateTime(conv.updated_at)} · {conv.message_count} ข้อความ
                  </p>
                </button>
                <button
                  type="button"
                  aria-label="ลบแชทนี้"
                  disabled={deletingConvId === conv.id}
                  onClick={() => void handleDeleteConversation(conv.id)}
                  className="mt-0.5 shrink-0 rounded p-1 text-muted-foreground opacity-70 hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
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
        compact ? "h-full rounded-none border-0" : "h-[calc(100dvh-11rem)] min-h-[480px]",
      )}
    >
      {!compact && (
        <aside className="hidden w-64 shrink-0 border-r bg-muted/20 md:block">
          {historyList}
        </aside>
      )}

      {historyOpen && (
        <div
          id="assistant-history-overlay"
          className="absolute inset-0 z-20 flex bg-background/80 backdrop-blur-[1px]"
        >
          <div className="h-full w-72 max-w-[85%] border-r bg-card shadow-lg">
            <div className="flex items-center justify-end border-b px-2 py-1.5">
              <button
                type="button"
                aria-label="ปิดประวัติแชท"
                onClick={() => setHistoryOpen(false)}
                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <RiCloseLine className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[calc(100%-37px)]">{historyList}</div>
          </div>
          <button
            type="button"
            aria-label="ปิดประวัติแชท"
            onClick={() => setHistoryOpen(false)}
            className="flex-1"
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <Button
              id="assistant-history-toggle"
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setHistoryOpen((v) => !v)}
              className={cn("h-7 gap-1 px-2 text-[11px]", !compact && "md:hidden")}
            >
              <RiHistoryLine className="h-3.5 w-3.5" />
              ประวัติ ({conversations.length})
            </Button>
            <RiSparkling2Line className="h-4 w-4 text-primary" aria-hidden />
            <span className="font-medium text-foreground">ผู้ช่วยร้าน (Agentic AI)</span>
            <Badge variant="outline" className="hidden font-mono text-[10px] sm:inline-flex">
              {modelName}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5">
            {compact && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={startNewChat}
                className="h-7 gap-1 px-2 text-[11px]"
              >
                <RiAddLine className="h-3.5 w-3.5" />
                ใหม่
              </Button>
            )}
            {configured === false ? (
              <Badge variant="outline" className="border-amber-600/40 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300">
                ยังไม่ได้ตั้งค่า AI
              </Badge>
            ) : configured === true ? (
              <Badge variant="success" className="text-[10px]">
                พร้อมใช้งาน
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {loadingConv && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
              กำลังโหลดประวัติแชท...
            </div>
          )}
        {configured === false && (
          <div className="rounded-lg border border-amber-600/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            ยังไม่ได้ตั้งค่าผู้ช่วย AI — สามารถตั้งค่า API Key (Gemini / OpenRouter / DeepSeek / Coze Cloud) ได้ที่{" "}
            <Link href="/settings?tab=assistant" className="font-medium underline underline-offset-2">
              ตั้งค่า → ผู้ช่วย AI
            </Link>{" "}
            ครับ
          </div>
        )}

        {entries.map((entry) => (
          <div
            key={entry.id}
            className={cn("flex flex-col", entry.role === "user" ? "items-end" : "items-start")}
          >
            <div
              className={cn(
                "max-w-[90%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[82%]",
                entry.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "border bg-muted/40 text-foreground",
              )}
            >
              {entry.text}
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
                  onConfirm={() => void handleConfirm(entry)}
                  onCancel={() => handleCancel(entry.id)}
                />
              </div>
            )}
          </div>
        ))}

        {busy && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
            กำลังค้นหาข้อมูลและวิเคราะห์คำสั่ง...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {entries.length <= 1 && !compact && (
        <div className="flex flex-wrap gap-1.5 border-t bg-muted/20 px-4 py-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setInput(q)}
              className="rounded-md border bg-background px-2.5 py-1 text-left text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="border-t bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t bg-card p-3">
        <Button
          id="assistant-mic-btn"
          type="button"
          variant={recording ? "destructive" : "outline"}
          size="icon"
          disabled={busy}
          onClick={() => void toggleRecording()}
          aria-label={recording ? "หยุดอัดเสียง" : "พูดสั่งงานด้วยไมโครโฟน"}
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
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!busy && input.trim()) void sendToAssistant(input);
            }
          }}
          rows={1}
          placeholder="วางแชทลูกค้า หรือพิมพ์คำสั่ง... (Enter ส่ง)"
          className="max-h-32 min-h-[40px] flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
        <Button
          id="assistant-send-btn"
          type="submit"
          size="icon"
          disabled={busy || !input.trim()}
          aria-label="ส่งข้อความ"
          className="h-10 w-10 shrink-0"
        >
          <RiSendPlane2Line className="h-4 w-4" />
        </Button>
      </form>
      </div>
    </div>
  );
}
