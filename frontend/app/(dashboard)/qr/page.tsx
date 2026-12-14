"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  RiCheckLine,
  RiDownloadLine,
  RiErrorWarningLine,
  RiFileCopyLine,
  RiImageLine,
  RiLoader4Line,
  RiQrCodeLine,
  RiRefreshLine,
  RiSettings3Line,
} from "@remixicon/react";

import {
  getPaymentSettings,
  getPromptPayQr,
  paymentSettingsConfigured,
} from "@/lib/api/payments";
import { parseBahtInput, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { PaymentSettings, Role } from "@/types/api";
import { PageHeader } from "@/components/layout/page-header";
import { downloadPaymentSlip } from "@/components/pos/payment-slip";
import { downloadQrSignPoster } from "@/components/pos/qr-sign-poster";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAX_AMOUNT_SATANG = 100_000_000; // 1,000,000.00 THB — backend contract ceiling
const QUICK_AMOUNTS_BAHT = [100, 300, 500, 1000, 2000, 5000] as const;
const SETTINGS_ROLES: Role[] = ["owner", "admin"];

function buildQuickRef(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `QUICK-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function formatBahtTwoDecimals(satang: number): string {
  return (
    "฿" +
    (satang / 100).toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export default function QuickQrPage() {
  const role = useAuthStore((state) => state.user?.role);
  const canEditSettings = !!role && SETTINGS_ROLES.includes(role);

  const [amountInput, setAmountInput] = useState("");
  const [reference, setReference] = useState("");
  const [correlationRef, setCorrelationRef] = useState(() => buildQuickRef());

  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  const [copiedAmount, setCopiedAmount] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [posterBusy, setPosterBusy] = useState(false);
  const [slipBusy, setSlipBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrHiResCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const amountSatang = useMemo(() => parseBahtInput(amountInput), [amountInput]);
  const amountTooHigh = amountSatang !== null && amountSatang > MAX_AMOUNT_SATANG;
  const amountValid =
    amountSatang !== null && amountSatang >= 1 && amountSatang <= MAX_AMOUNT_SATANG;

  function loadSettings(signal?: AbortSignal) {
    setSettingsLoading(true);
    setSettingsError(null);

    getPaymentSettings(signal)
      .then((value) => {
        if (!signal?.aborted) {
          setSettings(value);
        }
      })
      .catch((err: unknown) => {
        if (!signal?.aborted) {
          setSettings(null);
          setSettingsError(
            err instanceof Error ? err.message : "โหลดการตั้งค่าการรับเงินไม่สำเร็จ",
          );
        }
      })
      .finally(() => {
        if (!signal?.aborted) {
          setSettingsLoading(false);
        }
      });
  }

  useEffect(() => {
    const controller = new AbortController();
    loadSettings(controller.signal);
    return () => controller.abort();
  }, []);

  const promptPayConfigured =
    settings !== null && settings.promptpay_id.trim() !== "";

  useEffect(() => {
    if (!amountValid || !promptPayConfigured || amountSatang === null) {
      setQrPayload(null);
      setQrError(null);
      setQrLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setQrLoading(true);
      setQrError(null);

      getPromptPayQr(
        amountSatang,
        reference.trim() || correlationRef,
        controller.signal,
      )
        .then((response) => {
          if (!controller.signal.aborted) {
            setQrPayload(response.payload);
          }
        })
        .catch((err: unknown) => {
          if (!controller.signal.aborted) {
            setQrPayload(null);
            setQrError(
              err instanceof Error ? err.message : "สร้าง PromptPay QR ไม่สำเร็จ",
            );
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setQrLoading(false);
          }
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [amountSatang, amountValid, promptPayConfigured, reference, correlationRef]);

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !qrPayload) {
      return;
    }
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 184,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" },
    }).catch(() => setQrError("ไม่สามารถวาดรูป QR Code ได้"));
  }, [qrPayload]);

  useEffect(() => {
    if (!qrPayload) {
      qrHiResCanvasRef.current = null;
      return;
    }
    const canvas = document.createElement("canvas");
    qrHiResCanvasRef.current = canvas;
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 480,
      margin: 4,
      color: { dark: "#000000", light: "#ffffff" },
    }).catch(() => {
      qrHiResCanvasRef.current = null;
    });
  }, [qrPayload]);

  async function handleCopyText(text: string, onSuccess: () => void) {
    try {
      if (!navigator.clipboard) {
        return;
      }
      await navigator.clipboard.writeText(text);
      onSuccess();
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  }

  function handleDownloadQrPng() {
    const canvas = qrHiResCanvasRef.current ?? qrCanvasRef.current;
    if (!canvas || !amountValid || amountSatang === null) {
      return;
    }
    const amount = (amountSatang / 100).toFixed(2);
    const dataUrl = canvas.toDataURL("image/png");
    const anchor = document.createElement("a");
    anchor.href = dataUrl;
    anchor.download = `promptpay-qr-${amount}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function handleDownloadPoster() {
    const canvas = qrHiResCanvasRef.current ?? qrCanvasRef.current;
    if (!canvas || !amountValid || amountSatang === null || !settings) {
      return;
    }
    setPosterBusy(true);
    setDownloadError(null);
    try {
      await downloadQrSignPoster({
        recipientName:
          settings.promptpay_name.trim() || settings.bank_owner.trim() || "-",
        promptPayPhone: settings.promptpay_id.trim() || "-",
        bankName: settings.bank_name.trim() || "-",
        amountSatang,
        qrCanvas: canvas,
      });
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : "บันทึกรูปภาพป้าย QR ไม่สำเร็จ",
      );
    } finally {
      setPosterBusy(false);
    }
  }

  async function handleDownloadSlip() {
    if (!amountValid || amountSatang === null) {
      return;
    }
    setSlipBusy(true);
    setDownloadError(null);
    try {
      const configured = settings !== null && paymentSettingsConfigured(settings);
      const shopTitle =
        (configured && settings.promptpay_name.trim()) ||
        (configured && settings.bank_owner.trim()) ||
        "RAKA";
      await downloadPaymentSlip({
        shopName: shopTitle,
        amountSatang,
        qrCanvas: qrHiResCanvasRef.current ?? qrCanvasRef.current,
        bankName: configured ? settings.bank_name : null,
        accountNumber: configured ? settings.bank_account : null,
        accountOwner: configured ? settings.bank_owner : null,
        promptPayName: configured ? settings.promptpay_name : null,
        deliveryChannel: "-",
        saleDate: toDateInput(new Date()),
        reference: reference.trim() === "" ? null : reference.trim(),
      });
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : "บันทึกรูปภาพสลิปไม่สำเร็จ",
      );
    } finally {
      setSlipBusy(false);
    }
  }

  const configured = settings !== null && paymentSettingsConfigured(settings);
  const recipientDisplay =
    settings?.promptpay_name.trim() || settings?.bank_owner.trim() || "-";
  const promptPayDisplay = settings?.promptpay_id.trim() || "-";
  const bankDisplay = settings?.bank_name.trim() || "-";

  return (
    <div id="qr-page-div-1" data-testid="qr-page-div-1" className="space-y-4">
      <PageHeader
        title="สร้าง QR รับเงิน"
        description="สร้าง PromptPay QR ด่วนจากบัญชีที่ตั้งค่าไว้ โดยไม่ต้องเปิดออเดอร์ใหม่"
        actions={
          canEditSettings ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings?tab=payment">
                <RiSettings3Line className="h-4 w-4" />
                ตั้งค่าการรับเงิน
              </Link>
            </Button>
          ) : undefined
        }
      />

      {settingsError && (
        <Alert data-testid="qr-Alert-1" id="qr-Alert-1" className="qr-Alert-1" variant="destructive">
          <RiErrorWarningLine data-testid="qr-RiErrorWarningLine-1" id="qr-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="qr-AlertTitle-1" id="qr-AlertTitle-1" className="qr-AlertTitle-1">โหลดการตั้งค่าการรับเงินไม่สำเร็จ</AlertTitle>
          <AlertDescription data-testid="qr-AlertDescription-1" id="qr-AlertDescription-1" className="flex flex-wrap items-center justify-between gap-2">
            <span data-testid="qr-span-1" id="qr-span-1" className="qr-span-1">{settingsError}</span>
            <Button data-testid="qr-Button-1" id="qr-Button-1" className="qr-Button-1"
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadSettings()}
            >
              <RiRefreshLine data-testid="qr-RiRefreshLine-1" id="qr-RiRefreshLine-1" className="h-4 w-4" />
              ลองใหม่
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!settingsLoading && !settingsError && !promptPayConfigured && (
        <Alert data-testid="qr-Alert-2" id="qr-Alert-2" className="qr-Alert-2" variant="warning">
          <RiErrorWarningLine data-testid="qr-RiErrorWarningLine-2" id="qr-RiErrorWarningLine-2" className="h-4 w-4" />
          <AlertTitle data-testid="qr-AlertTitle-2" id="qr-AlertTitle-2" className="qr-AlertTitle-2">ยังไม่ได้ตั้งค่า PromptPay ID</AlertTitle>
          <AlertDescription data-testid="qr-AlertDescription-2" id="qr-AlertDescription-2" className="flex flex-wrap items-center justify-between gap-2">
            <span data-testid="qr-span-2" id="qr-span-2" className="qr-span-2">
              กรุณาตั้งค่า PromptPay ID ในหน้าตั้งค่าก่อนจึงจะสร้าง QR รับเงินได้
            </span>
            {canEditSettings && (
              <Button data-testid="qr-Button-2" id="qr-Button-2" className="qr-Button-2" variant="outline" size="sm" asChild>
                <Link data-testid="qr-Link-1" id="qr-Link-1" className="qr-Link-1" href="/settings?tab=payment">ไปหน้าตั้งค่า</Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div data-testid="qr-div-1" id="qr-div-1" className="grid gap-4 lg:grid-cols-12">
        <Card data-testid="qr-Card-1" id="qr-Card-1" className="lg:col-span-5">
          <CardHeader data-testid="qr-CardHeader-1" id="qr-CardHeader-1" className="qr-CardHeader-1">
            <CardTitle data-testid="qr-CardTitle-1" id="qr-CardTitle-1" className="text-base">ระบุยอดที่ต้องการรับ</CardTitle>
            <CardDescription data-testid="qr-CardDescription-1" id="qr-CardDescription-1" className="qr-CardDescription-1">
              พิมพ์ยอดเงินหรือกดยอดด่วน ระบบจะสร้าง QR ให้อัตโนมัติ
            </CardDescription>
          </CardHeader>
          <CardContent data-testid="qr-CardContent-1" id="qr-CardContent-1" className="space-y-4">
            <div data-testid="qr-div-2" id="qr-div-2" className="space-y-1.5">
              <Label data-testid="qr-Label-1" id="qr-Label-1" className="qr-Label-1" htmlFor="quick-qr-amount">จำนวนเงิน (บาท)</Label>
              <div data-testid="qr-div-3" id="qr-div-3" className="flex gap-2">
                <Input data-testid="qr-Input-1"
                  id="quick-qr-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="1000000"
                  step="any"
                  placeholder="0.00"
                  autoFocus
                  value={amountInput}
                  onChange={(event) => setAmountInput(event.target.value)}
                  className="text-lg font-semibold tabular-nums"
                />
                {amountInput !== "" && (
                  <Button data-testid="qr-Button-3" id="qr-Button-3" className="qr-Button-3"
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setAmountInput("");
                      setCorrelationRef(buildQuickRef());
                    }}
                  >
                    ล้าง
                  </Button>
                )}
              </div>
              {amountTooHigh && (
                <p data-testid="qr-p-1" id="qr-p-1" className="text-xs text-destructive">
                  ยอดเงินต้องไม่เกิน 1,000,000 บาท
                </p>
              )}
              {amountInput.trim() !== "" && !amountTooHigh && !amountValid && (
                <p data-testid="qr-p-2" id="qr-p-2" className="text-xs text-destructive">
                  กรุณาระบุยอดเงินมากกว่า 0 บาท
                </p>
              )}
            </div>

            <div data-testid="qr-div-4" id="qr-div-4" className="space-y-1.5">
              <p data-testid="qr-p-3" id="qr-p-3" className="text-xs text-muted-foreground">ยอดด่วน</p>
              <div data-testid="qr-div-5" id="qr-div-5" className="flex flex-wrap gap-1.5">
                {QUICK_AMOUNTS_BAHT.map((preset) => (
                  <Button data-testid="qr-Button-4" id={`qr-Button-4-${preset}`}
                    key={preset}
                    type="button"
                    variant={
                      amountInput === String(preset) ? "default" : "outline"
                    }
                    size="sm"
                    className="tabular-nums"
                    onClick={() => setAmountInput(String(preset))}
                  >
                    {preset.toLocaleString("th-TH")} ฿
                  </Button>
                ))}
              </div>
            </div>

            <div data-testid="qr-div-6" id="qr-div-6" className="space-y-1.5">
              <Label data-testid="qr-Label-2" id="qr-Label-2" className="qr-Label-2" htmlFor="quick-qr-reference">
                หมายเหตุ / เลขอ้างอิง (ไม่บังคับ)
              </Label>
              <Input data-testid="qr-Input-2" className="qr-Input-2"
                id="quick-qr-reference"
                placeholder="เช่น ค่ามัดจำ / ชื่อลูกค้า"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
              <p data-testid="qr-p-4" id="qr-p-4" className="text-xs text-muted-foreground">
                แสดงบนสลิปเมื่อกดบันทึกรูปภาพสลิป
              </p>
            </div>

            {amountValid && amountSatang !== null && (
              <div data-testid="qr-div-7" id="qr-div-7" className="flex flex-wrap gap-2">
                <Button data-testid="qr-Button-5" id="qr-Button-5" className="qr-Button-5"
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void handleCopyText((amountSatang / 100).toFixed(2), () => {
                      setCopiedAmount(true);
                      window.setTimeout(() => setCopiedAmount(false), 1600);
                    })
                  }
                >
                  {copiedAmount ? (
                    <RiCheckLine data-testid="qr-RiCheckLine-1" id="qr-RiCheckLine-1" className="h-4 w-4" />
                  ) : (
                    <RiFileCopyLine data-testid="qr-RiFileCopyLine-1" id="qr-RiFileCopyLine-1" className="h-4 w-4" />
                  )}
                  {copiedAmount ? "คัดลอกยอดแล้ว" : "คัดลอกยอด"}
                </Button>
              </div>
            )}

            {settings && (
              <div data-testid="qr-div-8" id="qr-div-8" className="rounded-lg border bg-muted/30 p-3 text-sm">
                <div data-testid="qr-div-9" id="qr-div-9" className="mb-2 flex items-center justify-between gap-2">
                  <span data-testid="qr-span-3" id="qr-span-3" className="text-xs font-medium text-muted-foreground">
                    บัญชีรับเงินที่ตั้งค่าไว้
                  </span>
                  {settings.bank_account.trim() !== "" && (
                    <Button data-testid="qr-Button-6" id="qr-Button-6"
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() =>
                        void handleCopyText(settings.bank_account, () => {
                          setCopiedAccount(true);
                          window.setTimeout(() => setCopiedAccount(false), 1600);
                        })
                      }
                    >
                      {copiedAccount ? (
                        <RiCheckLine data-testid="qr-RiCheckLine-2" id="qr-RiCheckLine-2" className="h-3.5 w-3.5" />
                      ) : (
                        <RiFileCopyLine data-testid="qr-RiFileCopyLine-2" id="qr-RiFileCopyLine-2" className="h-3.5 w-3.5" />
                      )}
                      {copiedAccount ? "คัดลอกเลขบัญชีแล้ว" : "คัดลอกเลขบัญชี"}
                    </Button>
                  )}
                </div>
                <dl data-testid="qr-dl-1" id="qr-dl-1" className="grid gap-2 text-xs sm:grid-cols-2">
                  <div data-testid="qr-div-10" id="qr-div-10" className="qr-div-10">
                    <dt data-testid="qr-dt-1" id="qr-dt-1" className="text-muted-foreground">PromptPay ID</dt>
                    <dd data-testid="qr-dd-1" id="qr-dd-1" className="font-medium tabular-nums">
                      {settings.promptpay_id || "-"}
                    </dd>
                  </div>
                  <div data-testid="qr-div-11" id="qr-div-11" className="qr-div-11">
                    <dt data-testid="qr-dt-2" id="qr-dt-2" className="text-muted-foreground">ชื่อบัญชี PromptPay</dt>
                    <dd data-testid="qr-dd-2" id="qr-dd-2" className="font-medium">
                      {settings.promptpay_name || "-"}
                    </dd>
                  </div>
                  <div data-testid="qr-div-12" id="qr-div-12" className="qr-div-12">
                    <dt data-testid="qr-dt-3" id="qr-dt-3" className="text-muted-foreground">ธนาคาร</dt>
                    <dd data-testid="qr-dd-3" id="qr-dd-3" className="font-medium">
                      {configured && settings.bank_name ? settings.bank_name : "-"}
                    </dd>
                  </div>
                  <div data-testid="qr-div-13" id="qr-div-13" className="qr-div-13">
                    <dt data-testid="qr-dt-4" id="qr-dt-4" className="text-muted-foreground">เลขที่บัญชี</dt>
                    <dd data-testid="qr-dd-4" id="qr-dd-4" className="font-medium tabular-nums">
                      {configured && settings.bank_account
                        ? settings.bank_account
                        : "-"}
                    </dd>
                  </div>
                  {configured && settings.bank_owner && (
                    <div data-testid="qr-div-14" id="qr-div-14" className="sm:col-span-2">
                      <dt data-testid="qr-dt-5" id="qr-dt-5" className="text-muted-foreground">ชื่อเจ้าของบัญชี</dt>
                      <dd data-testid="qr-dd-5" id="qr-dd-5" className="font-medium">{settings.bank_owner}</dd>
                    </div>
                  )}
                  {settings.note.trim() !== "" && (
                    <div data-testid="qr-div-15" id="qr-div-15" className="sm:col-span-2">
                      <dt data-testid="qr-dt-6" id="qr-dt-6" className="text-muted-foreground">หมายเหตุร้าน</dt>
                      <dd data-testid="qr-dd-6" id="qr-dd-6" className="whitespace-pre-wrap text-muted-foreground">
                        {settings.note}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="qr-Card-2" id="qr-Card-2" className="lg:col-span-7">
          <CardHeader data-testid="qr-CardHeader-2" id="qr-CardHeader-2" className="qr-CardHeader-2">
            <CardTitle data-testid="qr-CardTitle-2" id="qr-CardTitle-2" className="flex items-center gap-2 text-base">
              <RiQrCodeLine data-testid="qr-RiQrCodeLine-1" id="qr-RiQrCodeLine-1" className="h-4 w-4 text-muted-foreground" />
              ป้าย PromptPay QR
              {qrLoading && (
                <RiLoader4Line data-testid="qr-RiLoader4Line-1" id="qr-RiLoader4Line-1" className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </CardTitle>
            <CardDescription data-testid="qr-CardDescription-2" id="qr-CardDescription-2" className="qr-CardDescription-2">
              ให้ลูกค้าสแกนจากหน้าจอ หรือดาวน์โหลดรูปป้าย QR ส่งให้ลูกค้าทางแชท
            </CardDescription>
          </CardHeader>
          <CardContent data-testid="qr-CardContent-2" id="qr-CardContent-2" className="flex flex-col items-center gap-4">
            {qrError && (
              <Alert data-testid="qr-Alert-3" id="qr-Alert-3" variant="destructive" className="w-full">
                <RiErrorWarningLine data-testid="qr-RiErrorWarningLine-3" id="qr-RiErrorWarningLine-3" className="h-4 w-4" />
                <AlertTitle data-testid="qr-AlertTitle-3" id="qr-AlertTitle-3" className="qr-AlertTitle-3">สร้าง QR ไม่สำเร็จ</AlertTitle>
                <AlertDescription data-testid="qr-AlertDescription-3" id="qr-AlertDescription-3" className="qr-AlertDescription-3">{qrError}</AlertDescription>
              </Alert>
            )}

            {/* ป้าย SCAN ME. สัดส่วน 4:5 พื้นดำ #0B0B0D จุดเน้นแดง #FF263D */}
            <div data-testid="qr-div-16" id="qr-div-16"
              className="relative flex w-full max-w-[440px] flex-col justify-between gap-4 overflow-hidden rounded-md p-6 text-white shadow-lg sm:min-h-[550px] sm:p-7"
              style={{ backgroundColor: "#0B0B0D" }}
            >
              {/* ลายเส้นวงโค้งสีแดงมุมซ้ายล่าง */}
              <svg data-testid="qr-svg-1" id="qr-svg-1"
                className="pointer-events-none absolute bottom-0 left-0 h-auto w-[108px]"
                viewBox="0 0 220 220"
                fill="none"
                aria-hidden="true"
              >
                <circle data-testid="qr-circle-1" id="qr-circle-1" className="qr-circle-1" cx="0" cy="220" r="56" stroke="#FF263D" strokeWidth="5" />
                <circle data-testid="qr-circle-2" id="qr-circle-2" className="qr-circle-2" cx="0" cy="220" r="82" stroke="#FF263D" strokeWidth="5" />
                <circle data-testid="qr-circle-3" id="qr-circle-3" className="qr-circle-3" cx="0" cy="220" r="108" stroke="#FF263D" strokeWidth="5" />
                <circle data-testid="qr-circle-4" id="qr-circle-4" className="qr-circle-4" cx="0" cy="220" r="134" stroke="#FF263D" strokeWidth="5" />
                <circle data-testid="qr-circle-5" id="qr-circle-5" className="qr-circle-5" cx="0" cy="220" r="160" stroke="#FF263D" strokeWidth="5" />
                <circle data-testid="qr-circle-6" id="qr-circle-6" className="qr-circle-6" cx="0" cy="220" r="186" stroke="#FF263D" strokeWidth="5" />
              </svg>

              {/* แถวบน: ดาว 8 แฉก + PROMPTPAY */}
              <div data-testid="qr-div-17" id="qr-div-17" className="relative z-10 flex items-center justify-between gap-3">
                <svg data-testid="qr-svg-2" id="qr-svg-2"
                  className="h-8 w-8 shrink-0"
                  viewBox="0 0 48 48"
                  fill="none"
                  aria-hidden="true"
                >
                  <path data-testid="qr-path-1" id="qr-path-1" className="qr-path-1"
                    d="M24 2V46M2 24H46M8.44 8.44L39.56 39.56M39.56 8.44L8.44 39.56"
                    stroke="#FF263D"
                    strokeWidth="6.5"
                    strokeLinecap="butt"
                  />
                </svg>
                <span data-testid="qr-span-4" id="qr-span-4" className="text-xs font-medium tracking-widest text-white sm:text-sm">
                  PROMPTPAY
                </span>
              </div>

              {/* หัวข้อ SCAN ME. */}
              <div data-testid="qr-div-18" id="qr-div-18" className="relative z-10 text-left">
                <p data-testid="qr-p-5" id="qr-p-5" className="text-4xl font-medium leading-none tracking-tight text-white sm:text-5xl">
                  SCAN ME
                  <span data-testid="qr-span-5" id="qr-span-5" className="qr-span-5" style={{ color: "#FF263D" }} aria-hidden="true">
                    .
                  </span>
                </p>
                <p data-testid="qr-p-6" id="qr-p-6" className="mt-1 text-base font-medium text-white sm:text-lg">
                  สแกนเพื่อชำระเงิน
                </p>
              </div>

              {/* กรอบ QR สีขาวตรงกลาง + ลูกศรโค้งแดง */}
              <div data-testid="qr-div-19" id="qr-div-19" className="relative z-10 flex items-center justify-center px-8">
                <div data-testid="qr-div-20" id="qr-div-20" className="grid h-[204px] w-[204px] shrink-0 place-items-center rounded-2xl bg-white p-2.5">
                  {qrPayload && amountValid ? (
                    <canvas data-testid="qr-canvas-1" id="qr-canvas-1"
                      ref={qrCanvasRef}
                      aria-label="PromptPay QR สำหรับยอดนี้"
                      className="block h-[184px] w-[184px] rounded-md bg-white"
                    />
                  ) : (
                    <div data-testid="qr-div-21" id="qr-div-21" className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-zinc-600">
                      <RiQrCodeLine data-testid="qr-RiQrCodeLine-2" id="qr-RiQrCodeLine-2" className="h-8 w-8 opacity-40" />
                      <p data-testid="qr-p-7" id="qr-p-7" className="text-xs font-light leading-snug">
                        {settingsLoading
                          ? "กำลังโหลดข้อมูล..."
                          : !promptPayConfigured
                            ? "ยังไม่ได้ตั้งค่า PromptPay ID"
                            : "ยังไม่มี QR สำหรับชำระเงิน"}
                      </p>
                    </div>
                  )}
                </div>

                <svg data-testid="qr-svg-3" id="qr-svg-3"
                  className="pointer-events-none absolute right-0 top-[10%] h-auto w-11 sm:w-12"
                  viewBox="0 0 88 96"
                  fill="none"
                  aria-hidden="true"
                >
                  <path data-testid="qr-path-2" id="qr-path-2" className="qr-path-2"
                    d="M66 10C76 34 62 66 20 74"
                    stroke="#FF263D"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                  />
                  <path data-testid="qr-path-3" id="qr-path-3" className="qr-path-3"
                    d="M34 56L16 74L38 84"
                    stroke="#FF263D"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              {/* ข้อมูลผู้รับและยอดชำระ */}
              <div data-testid="qr-div-22" id="qr-div-22" className="relative z-10 flex flex-col items-center gap-2 px-6 text-center">
                <dl data-testid="qr-dl-2" id="qr-dl-2" className="w-full space-y-0.5 text-xs sm:text-sm">
                  <div data-testid="qr-div-23" id="qr-div-23" className="flex flex-wrap justify-center gap-x-1.5 break-words">
                    <dt data-testid="qr-dt-7" id="qr-dt-7" className="font-light text-zinc-300">ชื่อผู้รับเงิน:</dt>
                    <dd data-testid="qr-dd-7" id="qr-dd-7" className="font-medium text-white">{recipientDisplay}</dd>
                  </div>
                  <div data-testid="qr-div-24" id="qr-div-24" className="flex flex-wrap justify-center gap-x-1.5 break-words">
                    <dt data-testid="qr-dt-8" id="qr-dt-8" className="font-light text-zinc-300">เบอร์พร้อมเพย์:</dt>
                    <dd data-testid="qr-dd-8" id="qr-dd-8" className="font-medium tabular-nums text-white">
                      {promptPayDisplay}
                    </dd>
                  </div>
                  <div data-testid="qr-div-25" id="qr-div-25" className="flex flex-wrap justify-center gap-x-1.5 break-words">
                    <dt data-testid="qr-dt-9" id="qr-dt-9" className="font-light text-zinc-300">ธนาคาร:</dt>
                    <dd data-testid="qr-dd-9" id="qr-dd-9" className="font-medium text-white">{bankDisplay}</dd>
                  </div>
                </dl>

                <div data-testid="qr-div-26" id="qr-div-26"
                  className="my-0.5 h-[2px] w-full max-w-[240px]"
                  style={{ backgroundColor: "#FF263D" }}
                  aria-hidden="true"
                />

                <div data-testid="qr-div-27" id="qr-div-27" className="flex flex-wrap items-baseline justify-center gap-x-2">
                  <span data-testid="qr-span-6" id="qr-span-6" className="text-base font-light text-white sm:text-lg">
                    ยอดชำระ
                  </span>
                  <strong data-testid="qr-strong-1" id="qr-strong-1" className="text-2xl font-medium tabular-nums text-white sm:text-3xl">
                    {amountValid && amountSatang !== null
                      ? formatBahtTwoDecimals(amountSatang)
                      : "฿0.00"}
                  </strong>
                </div>
              </div>
            </div>

            <div data-testid="qr-div-28" id="qr-div-28" className="flex w-full flex-wrap items-center justify-center gap-2">
              <Button data-testid="qr-Button-7" id="qr-Button-7" className="qr-Button-7"
                type="button"
                disabled={!qrPayload || !amountValid || qrLoading || posterBusy}
                onClick={handleDownloadPoster}
              >
                {posterBusy ? (
                  <RiLoader4Line data-testid="qr-RiLoader4Line-2" id="qr-RiLoader4Line-2" className="h-4 w-4 animate-spin" />
                ) : (
                  <RiImageLine data-testid="qr-RiImageLine-1" id="qr-RiImageLine-1" className="h-4 w-4" />
                )}
                {posterBusy ? "กำลังสร้างป้าย..." : "ดาวน์โหลดป้าย QR"}
              </Button>
              <Button data-testid="qr-Button-8" id="qr-Button-8" className="qr-Button-8"
                type="button"
                variant="outline"
                disabled={!qrPayload || !amountValid || qrLoading}
                onClick={handleDownloadQrPng}
              >
                <RiDownloadLine data-testid="qr-RiDownloadLine-1" id="qr-RiDownloadLine-1" className="h-4 w-4" />
                ดาวน์โหลดเฉพาะ QR
              </Button>
              <Button data-testid="qr-Button-9" id="qr-Button-9" className="qr-Button-9"
                type="button"
                variant="outline"
                disabled={!qrPayload || !amountValid || qrLoading || slipBusy}
                onClick={handleDownloadSlip}
              >
                {slipBusy ? (
                  <RiLoader4Line data-testid="qr-RiLoader4Line-3" id="qr-RiLoader4Line-3" className="h-4 w-4 animate-spin" />
                ) : (
                  <RiDownloadLine data-testid="qr-RiDownloadLine-2" id="qr-RiDownloadLine-2" className="h-4 w-4" />
                )}
                {slipBusy ? "กำลังสร้างสลิป..." : "บันทึกรูปภาพสลิป"}
              </Button>
            </div>

            {downloadError && (
              <Alert data-testid="qr-Alert-4" id="qr-Alert-4" variant="destructive" className="w-full">
                <RiErrorWarningLine data-testid="qr-RiErrorWarningLine-4" id="qr-RiErrorWarningLine-4" className="h-4 w-4" />
                <AlertTitle data-testid="qr-AlertTitle-4" id="qr-AlertTitle-4" className="qr-AlertTitle-4">บันทึกรูปภาพไม่สำเร็จ</AlertTitle>
                <AlertDescription data-testid="qr-AlertDescription-4" id="qr-AlertDescription-4" className="qr-AlertDescription-4">{downloadError}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
