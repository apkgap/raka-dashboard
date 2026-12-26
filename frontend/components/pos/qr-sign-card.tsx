"use client";

import type { RefObject } from "react";
import { RiQrCodeLine } from "@remixicon/react";

function formatBahtAmount(satang: number): string {
  return `${(satang / 100).toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} บาท`;
}

export type QrSignCardProps = {
  qrCanvasRef: RefObject<HTMLCanvasElement | null>;
  qrPayload: string | null;
  amountSatang: number;
  amountValid: boolean;
  recipientName: string;
  promptPayPhone: string;
  bankName: string;
  buyerName?: string;
  itemName?: string;
  loading?: boolean;
  promptPayConfigured?: boolean;
  emptyLabel?: string;
};

export function QrSignCard({
  qrCanvasRef,
  qrPayload,
  amountSatang,
  amountValid,
  recipientName,
  promptPayPhone,
  bankName,
  buyerName,
  itemName,
  loading = false,
  promptPayConfigured = true,
  emptyLabel,
}: QrSignCardProps) {
  const fallbackText =
    emptyLabel ??
    (loading
      ? "กำลังโหลดข้อมูล..."
      : !promptPayConfigured
        ? "ยังไม่ได้ตั้งค่า PromptPay ID"
        : "ยังไม่มี QR สำหรับชำระเงิน");

  return (
    <div data-testid="pos-qr-sign-card-div-1" id="pos-qr-sign-card-div-1"
      className="relative mx-auto flex w-full max-w-[440px] flex-col justify-between gap-4 overflow-hidden rounded-md p-6 text-white shadow-lg sm:min-h-[550px] sm:p-7"
      style={{ backgroundColor: "#0B0B0D" }}
    >
      {/* ลายเส้นวงโค้งสีแดงมุมซ้ายล่าง */}
      <svg data-testid="pos-qr-sign-card-svg-1" id="pos-qr-sign-card-svg-1"
        className="pointer-events-none absolute bottom-0 left-0 h-auto w-[108px]"
        viewBox="0 0 220 220"
        fill="none"
        aria-hidden="true"
      >
        <circle data-testid="pos-qr-sign-card-circle-1" id="pos-qr-sign-card-circle-1" className="pos-qr-sign-card-circle-1" cx="0" cy="220" r="56" stroke="#FF263D" strokeWidth="5" />
        <circle data-testid="pos-qr-sign-card-circle-2" id="pos-qr-sign-card-circle-2" className="pos-qr-sign-card-circle-2" cx="0" cy="220" r="82" stroke="#FF263D" strokeWidth="5" />
        <circle data-testid="pos-qr-sign-card-circle-3" id="pos-qr-sign-card-circle-3" className="pos-qr-sign-card-circle-3" cx="0" cy="220" r="108" stroke="#FF263D" strokeWidth="5" />
        <circle data-testid="pos-qr-sign-card-circle-4" id="pos-qr-sign-card-circle-4" className="pos-qr-sign-card-circle-4" cx="0" cy="220" r="134" stroke="#FF263D" strokeWidth="5" />
        <circle data-testid="pos-qr-sign-card-circle-5" id="pos-qr-sign-card-circle-5" className="pos-qr-sign-card-circle-5" cx="0" cy="220" r="160" stroke="#FF263D" strokeWidth="5" />
        <circle data-testid="pos-qr-sign-card-circle-6" id="pos-qr-sign-card-circle-6" className="pos-qr-sign-card-circle-6" cx="0" cy="220" r="186" stroke="#FF263D" strokeWidth="5" />
      </svg>

      {/* แถวบน: ดาว 8 แฉก + PROMPTPAY */}
      <div data-testid="pos-qr-sign-card-div-2" id="pos-qr-sign-card-div-2" className="relative z-10 flex items-center justify-between gap-3">
        <svg data-testid="pos-qr-sign-card-svg-2" id="pos-qr-sign-card-svg-2"
          className="h-8 w-8 shrink-0"
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
        >
          <path data-testid="pos-qr-sign-card-path-1" id="pos-qr-sign-card-path-1" className="pos-qr-sign-card-path-1"
            d="M24 2V46M2 24H46M8.44 8.44L39.56 39.56M39.56 8.44L8.44 39.56"
            stroke="#FF263D"
            strokeWidth="6.5"
            strokeLinecap="butt"
          />
        </svg>
        <span data-testid="pos-qr-sign-card-span-1" id="pos-qr-sign-card-span-1" className="text-xs font-medium tracking-widest text-white sm:text-sm">
          PROMPTPAY
        </span>
      </div>

      {/* หัวข้อ SCAN ME. */}
      <div data-testid="pos-qr-sign-card-div-3" id="pos-qr-sign-card-div-3" className="relative z-10 text-left">
        <p data-testid="pos-qr-sign-card-p-1" id="pos-qr-sign-card-p-1" className="text-4xl font-medium leading-none tracking-tight text-white sm:text-5xl">
          SCAN ME
          <span data-testid="pos-qr-sign-card-span-2" id="pos-qr-sign-card-span-2" className="pos-qr-sign-card-span-2" style={{ color: "#FF263D" }} aria-hidden="true">
            .
          </span>
        </p>
        <p data-testid="pos-qr-sign-card-p-2" id="pos-qr-sign-card-p-2" className="mt-1 text-base font-medium text-white sm:text-lg">
          สแกนเพื่อชำระเงิน
        </p>
      </div>

      {/* กรอบ QR สีขาวตรงกลาง + ลูกศรโค้งแดง */}
      <div data-testid="pos-qr-sign-card-div-4" id="pos-qr-sign-card-div-4" className="relative z-10 flex items-center justify-center px-8">
        <div data-testid="pos-qr-sign-card-div-5" id="pos-qr-sign-card-div-5" className="grid h-[204px] w-[204px] shrink-0 place-items-center rounded-2xl bg-white p-2.5">
          {qrPayload && amountValid ? (
            <canvas data-testid="pos-qr-sign-card-canvas-1" id="pos-qr-sign-card-canvas-1"
              ref={qrCanvasRef}
              aria-label="PromptPay QR สำหรับยอดนี้"
              className="block h-[184px] w-[184px] rounded-md bg-white"
            />
          ) : (
            <div data-testid="pos-qr-sign-card-div-6" id="pos-qr-sign-card-div-6" className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-zinc-600">
              <RiQrCodeLine data-testid="pos-qr-sign-card-RiQrCodeLine-1" id="pos-qr-sign-card-RiQrCodeLine-1" className="h-8 w-8 opacity-40" />
              <p data-testid="pos-qr-sign-card-p-3" id="pos-qr-sign-card-p-3" className="text-xs font-light leading-snug">{fallbackText}</p>
            </div>
          )}
        </div>

        <svg data-testid="pos-qr-sign-card-svg-3" id="pos-qr-sign-card-svg-3"
          className="pointer-events-none absolute right-0 top-[10%] h-auto w-11 sm:w-12"
          viewBox="0 0 88 96"
          fill="none"
          aria-hidden="true"
        >
          <path data-testid="pos-qr-sign-card-path-2" id="pos-qr-sign-card-path-2" className="pos-qr-sign-card-path-2"
            d="M66 10C76 34 62 66 20 74"
            stroke="#FF263D"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path data-testid="pos-qr-sign-card-path-3" id="pos-qr-sign-card-path-3" className="pos-qr-sign-card-path-3"
            d="M34 56L16 74L38 84"
            stroke="#FF263D"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* ข้อมูลผู้รับและยอดชำระ */}
      <div data-testid="pos-qr-sign-card-div-7" id="pos-qr-sign-card-div-7" className="relative z-10 flex flex-col items-center gap-2 px-6 text-center">
        <dl data-testid="pos-qr-sign-card-dl-1" id="pos-qr-sign-card-dl-1" className="w-full space-y-0.5 text-xs sm:text-sm">
          <div data-testid="pos-qr-sign-card-div-8" id="pos-qr-sign-card-div-8" className="flex flex-wrap justify-center gap-x-1.5 break-words">
            <dt data-testid="pos-qr-sign-card-dt-1" id="pos-qr-sign-card-dt-1" className="font-light text-zinc-300">ชื่อผู้รับเงิน:</dt>
            <dd data-testid="pos-qr-sign-card-dd-1" id="pos-qr-sign-card-dd-1" className="font-medium text-white">{recipientName || "-"}</dd>
          </div>
          <div data-testid="pos-qr-sign-card-div-9" id="pos-qr-sign-card-div-9" className="flex flex-wrap justify-center gap-x-1.5 break-words">
            <dt data-testid="pos-qr-sign-card-dt-2" id="pos-qr-sign-card-dt-2" className="font-light text-zinc-300">เบอร์พร้อมเพย์:</dt>
            <dd data-testid="pos-qr-sign-card-dd-2" id="pos-qr-sign-card-dd-2" className="font-medium tabular-nums text-white">
              {promptPayPhone || "-"}
            </dd>
          </div>
          <div data-testid="pos-qr-sign-card-div-10" id="pos-qr-sign-card-div-10" className="flex flex-wrap justify-center gap-x-1.5 break-words">
            <dt data-testid="pos-qr-sign-card-dt-3" id="pos-qr-sign-card-dt-3" className="font-light text-zinc-300">ธนาคาร:</dt>
            <dd data-testid="pos-qr-sign-card-dd-3" id="pos-qr-sign-card-dd-3" className="font-medium text-white">{bankName || "-"}</dd>
          </div>
          {(buyerName || itemName) && (
            <div data-testid="pos-qr-sign-card-div-13" id="pos-qr-sign-card-div-13" className="flex flex-wrap justify-center gap-x-1.5 break-words">
              <dt data-testid="pos-qr-sign-card-dt-4" id="pos-qr-sign-card-dt-4" className="font-light text-zinc-300">ผู้ซื้อ:</dt>
              <dd data-testid="pos-qr-sign-card-dd-4" id="pos-qr-sign-card-dd-4" className="font-medium text-white">
                {[buyerName, itemName].filter(Boolean).join(" · ")}
              </dd>
            </div>
          )}
        </dl>

        <div data-testid="pos-qr-sign-card-div-11" id="pos-qr-sign-card-div-11"
          className="my-0.5 h-[2px] w-full max-w-[240px]"
          style={{ backgroundColor: "#FF263D" }}
          aria-hidden="true"
        />

        <div data-testid="pos-qr-sign-card-div-12" id="pos-qr-sign-card-div-12" className="flex flex-wrap items-baseline justify-center gap-x-2">
          <span data-testid="pos-qr-sign-card-span-3" id="pos-qr-sign-card-span-3" className="text-base font-light text-white sm:text-lg">
            ยอดชำระ
          </span>
          <strong data-testid="pos-qr-sign-card-strong-1" id="pos-qr-sign-card-strong-1" className="text-2xl font-medium tabular-nums text-white sm:text-3xl">
            {amountValid ? formatBahtAmount(amountSatang) : "0 บาท"}
          </strong>
        </div>
      </div>
    </div>
  );
}
