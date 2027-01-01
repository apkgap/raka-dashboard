"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  RiCameraLine,
  RiCheckLine,
  RiCloseLine,
  RiImageLine,
  RiLoader4Line,
  RiQrScan2Line,
  RiSearchLine,
} from "@remixicon/react";

import {
  lookupProductsByCode,
  type ProductLookupMatch,
} from "@/lib/api/products";
import { formatTHB } from "@/lib/format";
import { recognizeSkuFromImage } from "@/lib/sku-ocr";
import type { ProductListItem } from "@/types/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAX_SOURCE_BYTES = 50 * 1024 * 1024; // 50 MB (supports 20–40 MB phone photos)

export function SkuLabelScanner({
  triggerLabel = "สแกนฉลาก SKU",
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  mode = "select-product",
  onSelectProduct,
  onUseCode,
  disabled,
}: {
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "secondary" | "ghost";
  triggerSize?: "default" | "sm" | "lg" | "icon";
  triggerClassName?: string;
  /** `select-product` adds a matched product in POS; `use-code` fills SKU/search. */
  mode?: "select-product" | "use-code";
  onSelectProduct?: (product: ProductListItem) => void;
  onUseCode?: (code: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [rawText, setRawText] = useState("");
  const [candidates, setCandidates] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [matches, setMatches] = useState<ProductLookupMatch[]>([]);
  const [searchedCode, setSearchedCode] = useState("");
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function resetState() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setOcrBusy(false);
    setProgress(0);
    setStatusText("");
    setRawText("");
    setCandidates([]);
    setCode("");
    setError(null);
    setMatches([]);
    setSearchedCode("");
    setJustAdded(null);
  }

  async function runLookup(target: string) {
    const trimmed = target.trim();
    if (!trimmed) {
      setMatches([]);
      setSearchedCode("");
      return;
    }
    setLookupBusy(true);
    setError(null);
    try {
      const res = await lookupProductsByCode(trimmed);
      setMatches(res.items ?? []);
      setSearchedCode(trimmed);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "ไม่สามารถค้นหาสินค้าจากรหัสนี้ได้",
      );
    } finally {
      setLookupBusy(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/") || file.size > MAX_SOURCE_BYTES) {
      setError("กรุณาเลือกรูปภาพขนาดไม่เกิน 50 MB");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setError(null);
    setOcrBusy(true);
    setProgress(5);
    setStatusText("กำลังเริ่มอ่านข้อความ...");
    setMatches([]);
    setSearchedCode("");
    setJustAdded(null);

    try {
      const result = await recognizeSkuFromImage(file, (pct, text) => {
        setProgress(pct);
        setStatusText(text);
      });
      setRawText(result.rawText);
      setCandidates(result.candidates);

      if (result.candidates.length > 0) {
        const best = result.candidates[0];
        setCode(best);
        await runLookup(best);
      } else {
        setCode("");
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "อ่านข้อความจากรูปไม่สำเร็จ กรุณาลองถ่ายใหม่ให้ชัดขึ้น",
      );
    } finally {
      setOcrBusy(false);
    }
  }

  function handleSelectMatch(product: ProductLookupMatch) {
    if (mode === "select-product" && onSelectProduct) {
      onSelectProduct(product);
      setJustAdded(product.sku || product.name);
      return;
    }
    if (onUseCode) {
      onUseCode(product.sku || code.trim() || product.name);
      setOpen(false);
    }
  }

  function handleConfirmCode() {
    const trimmed = code.trim();
    if (!trimmed || !onUseCode) return;
    onUseCode(trimmed);
    setOpen(false);
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetState();
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          id="sku-scanner-trigger"
          data-testid="sku-scanner-trigger"
          type="button"
          variant={triggerVariant}
          size={triggerSize}
          disabled={disabled}
          className={triggerClassName}
        >
          <RiQrScan2Line id="sku-scanner-trigger-icon" className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span id="sku-scanner-trigger-label">{triggerLabel}</span>
        </Button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px]" />
        <Dialog.Content
          id="sku-scanner-dialog"
          data-testid="sku-scanner-dialog"
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[min(94vw,32rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xl"
        >
          <div id="sku-scanner-head" className="flex items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5">
            <div id="sku-scanner-head-text" className="space-y-0.5">
              <Dialog.Title className="flex items-center gap-2 text-base font-semibold">
                <RiQrScan2Line id="sku-scanner-head-icon" className="h-4 w-4 text-primary" aria-hidden="true" />
                สแกนฉลากสินค้า (Label OCR)
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted-foreground">
                ถ่ายรูปสติ๊กเกอร์ที่มีคำว่า SKU / CODE / MODEL เพื่อดึงรหัสและค้นหาสินค้า
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                id="sku-scanner-close"
                type="button"
                aria-label="ปิดหน้าต่างสแกนฉลาก"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <RiCloseLine id="sku-scanner-close-icon" className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div id="sku-scanner-body" className="space-y-4 overflow-y-auto p-4 sm:p-5">
            {/* Hidden inputs for camera & gallery */}
            <input
              id="sku-scanner-camera-input"
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleFileChange}
            />
            <input
              id="sku-scanner-file-input"
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            <div id="sku-scanner-actions" className="grid grid-cols-2 gap-2">
              <Button
                id="sku-scanner-btn-camera"
                type="button"
                disabled={ocrBusy}
                onClick={() => cameraRef.current?.click()}
                className="w-full"
              >
                <RiCameraLine id="sku-scanner-btn-cam-icon" className="mr-1.5 h-4 w-4" aria-hidden="true" />
                ถ่ายรูปฉลาก
              </Button>
              <Button
                id="sku-scanner-btn-file"
                type="button"
                variant="outline"
                disabled={ocrBusy}
                onClick={() => fileRef.current?.click()}
                className="w-full"
              >
                <RiImageLine id="sku-scanner-btn-file-icon" className="mr-1.5 h-4 w-4" aria-hidden="true" />
                เลือกรูปจากเครื่อง
              </Button>
            </div>

            {previewUrl && (
              <div id="sku-scanner-preview-wrap" className="overflow-hidden rounded-lg border bg-muted/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  id="sku-scanner-preview-img"
                  src={previewUrl}
                  alt="ตัวอย่างรูปฉลากสินค้า"
                  className="max-h-44 w-full object-contain"
                />
              </div>
            )}

            {ocrBusy && (
              <div id="sku-scanner-progress" className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
                <div id="sku-scanner-progress-row" className="flex items-center justify-between text-xs">
                  <span id="sku-scanner-progress-text" className="flex items-center gap-1.5 text-muted-foreground">
                    <RiLoader4Line id="sku-scanner-spinner" className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    {statusText || "กำลังอ่านข้อความ..."}
                  </span>
                  <span id="sku-scanner-progress-pct" className="font-medium tabular-nums">
                    {progress}%
                  </span>
                </div>
                <div id="sku-scanner-progress-bar" className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    id="sku-scanner-progress-fill"
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <p
                id="sku-scanner-error"
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            )}

            {candidates.length > 0 && (
              <div id="sku-scanner-candidates" className="space-y-1.5">
                <p id="sku-scanner-candidates-label" className="text-xs text-muted-foreground">
                  รหัสที่พบจากฉลาก (กดเพื่อค้นหา)
                </p>
                <div id="sku-scanner-candidates-list" className="flex flex-wrap gap-1.5">
                  {candidates.map((item) => (
                    <button
                      id={`sku-scanner-candidate-${item}`}
                      key={item}
                      type="button"
                      onClick={() => {
                        setCode(item);
                        void runLookup(item);
                      }}
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                        code.trim().toUpperCase() === item.toUpperCase()
                          ? "border-primary bg-primary font-semibold text-primary-foreground"
                          : "border-border bg-muted/40 text-foreground hover:bg-muted"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Editable code input */}
            <div id="sku-scanner-code-field" className="space-y-1.5">
              <Label htmlFor="sku-scanner-code-input">รหัส SKU / คำค้น (แก้ไขได้ก่อนยืนยัน)</Label>
              <div id="sku-scanner-code-row" className="flex items-center gap-2">
                <Input
                  id="sku-scanner-code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void runLookup(code);
                    }
                  }}
                  placeholder="เช่น ATK-N9-BLK"
                  className="font-mono"
                />
                <Button
                  id="sku-scanner-btn-lookup"
                  type="button"
                  variant="secondary"
                  disabled={lookupBusy || !code.trim()}
                  onClick={() => void runLookup(code)}
                >
                  {lookupBusy ? (
                    <RiLoader4Line id="sku-scanner-lookup-spin" className="h-4 w-4 animate-spin" />
                  ) : (
                    <RiSearchLine id="sku-scanner-lookup-icon" className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            {mode === "use-code" && onUseCode && code.trim() !== "" && (
              <Button
                id="sku-scanner-btn-use-code"
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleConfirmCode}
              >
                <RiCheckLine id="sku-scanner-use-code-icon" className="mr-1.5 h-4 w-4" aria-hidden="true" />
                ใช้รหัส “{code.trim()}”
              </Button>
            )}

            {justAdded && (
              <p
                id="sku-scanner-added-msg"
                role="status"
                className="flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
              >
                <RiCheckLine id="sku-scanner-added-icon" className="h-4 w-4 shrink-0" aria-hidden="true" />
                เพิ่ม “{justAdded}” เข้าออเดอร์แล้ว (กดซ้ำเพื่อบวกจำนวน +1)
              </p>
            )}

            {/* Matched products list */}
            {searchedCode && !lookupBusy && (
              <div id="sku-scanner-results" className="space-y-2">
                <p id="sku-scanner-results-label" className="text-xs text-muted-foreground">
                  {matches.length > 0
                    ? `พบสินค้าที่ตรงกับ “${searchedCode}” (${matches.length} รายการ)`
                    : `ไม่พบสินค้าที่ตรงกับ “${searchedCode}” — ลองแก้รหัสด้านบนแล้วกดค้นหาอีกครั้ง`}
                </p>
                {matches.length > 0 && (
                  <ul id="sku-scanner-results-list" className="divide-y rounded-lg border">
                    {matches.map((product) => (
                      <li
                        id={`sku-scanner-match-${product.id}`}
                        key={product.id}
                        className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div id={`sku-scanner-match-meta-${product.id}`} className="min-w-0 space-y-0.5">
                          <div id={`sku-scanner-match-head-${product.id}`} className="flex flex-wrap items-center gap-1.5">
                            <span id={`sku-scanner-match-name-${product.id}`} className="text-sm font-medium">
                              {product.name}
                            </span>
                            {product.sku && (
                              <Badge id={`sku-scanner-match-sku-${product.id}`} variant="outline" className="font-mono text-[11px]">
                                {product.sku}
                              </Badge>
                            )}
                            {product.match_type === "exact_sku" && (
                              <Badge id={`sku-scanner-match-exact-${product.id}`} variant="secondary" className="text-[11px]">
                                ตรง SKU
                              </Badge>
                            )}
                          </div>
                          <p id={`sku-scanner-match-sub-${product.id}`} className="text-xs text-muted-foreground tabular-nums">
                            {formatTHB(product.price_satang)}
                            {product.stock_tracked ? ` · คงเหลือ ${product.stock_qty}` : ""}
                          </p>
                        </div>
                        <Button
                          id={`sku-scanner-match-btn-${product.id}`}
                          type="button"
                          size="sm"
                          onClick={() => handleSelectMatch(product)}
                          className="shrink-0"
                        >
                          {mode === "select-product" ? "เพิ่มเข้าออเดอร์" : "เลือกสินค้านี้"}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {rawText && (
              <details id="sku-scanner-raw-details" className="rounded-lg border bg-muted/20 px-3 py-2">
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  ดูข้อความดิบทั้งหมดที่อ่านได้จากฉลาก
                </summary>
                <pre
                  id="sku-scanner-raw-text"
                  className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-foreground/80"
                >
                  {rawText}
                </pre>
              </details>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
