"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiAlertLine, RiArrowRightLine, RiImageDownloadLine, RiGalleryLine, RiRefreshLine } from "@remixicon/react";

import { getProducts } from "@/lib/api/products";
import { formatCount } from "@/lib/format";
import { LoadError } from "@/components/dashboard/load-error";
import { StatCard } from "@/components/dashboard/stat-card";
import { CommandBlock } from "@/components/tools/command-block";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const PAGE_SIZE = 100;
// 1000 products is far more than this catalog holds; the cap keeps a runaway
// loop from hammering the API if `total` ever grows unexpectedly.
const MAX_PAGES = 10;

type ImageCoverage = {
  total: number;
  withImage: number;
  scanned: number;
  // False when the API build omits image_path from the list payload; the
  // count would then be a lie rather than an empty catalog.
  fieldSeen: boolean;
};

async function loadCoverage(signal: AbortSignal): Promise<ImageCoverage> {
  let page = 1;
  let total = 0;
  let scanned = 0;
  let withImage = 0;
  let fieldSeen = false;

  while (page <= MAX_PAGES) {
    const data = await getProducts({ page, limit: PAGE_SIZE }, signal);
    total = data.total;
    scanned += data.items.length;
    for (const item of data.items) {
      if (Object.prototype.hasOwnProperty.call(item, "image_path")) {
        fieldSeen = true;
      }
      if (typeof item.image_path === "string" && item.image_path.length > 0) {
        withImage += 1;
      }
    }

    if (data.items.length === 0 || scanned >= total) {
      break;
    }
    page += 1;
  }

  return { total, withImage, scanned, fieldSeen };
}

function toError(error: unknown): Error {
  return error instanceof Error
    ? error
    : new Error("ไม่สามารถนับจำนวนสินค้าที่มีรูปได้");
}

export function ProductImagesCard() {
  const [coverage, setCoverage] = useState<ImageCoverage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    loadCoverage(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setCoverage(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setCoverage(null);
        setError(toError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  const missing =
    coverage === null ? 0 : Math.max(0, coverage.scanned - coverage.withImage);
  const partial = coverage !== null && coverage.scanned < coverage.total;

  return (
    <Card>
      <CardHeader>
        <div id="tools-product-images-card-div-1" data-testid="tools-product-images-card-div-1" className="flex flex-wrap items-start justify-between gap-2">
          <div id="tools-product-images-card-div-2" data-testid="tools-product-images-card-div-2" className="space-y-1">
            <div id="tools-product-images-card-div-3" data-testid="tools-product-images-card-div-3" className="flex flex-wrap items-center gap-2">
              <CardTitle>รูปสินค้า</CardTitle>
              <Badge data-testid="tools-product-images-card-Badge-1" id="tools-product-images-card-Badge-1" className="tools-product-images-card-Badge-1" variant="outline">backend/assets/product-images</Badge>
            </div>
            <CardDescription>
              รูปถูกเก็บเป็นไฟล์ใน <code id="tools-product-images-card-code-1" data-testid="tools-product-images-card-code-1" className="font-mono">backend/assets/product-images/</code>{" "}
              และเสิร์ฟจาก API ที่ <code id="tools-product-images-card-code-2" data-testid="tools-product-images-card-code-2" className="font-mono">/media/products/&lt;file&gt;</code>{" "}
              (นอก /api/v1 ไม่ต้องล็อกอิน)
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading}
          >
            <RiRefreshLine className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            รีเฟรช
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <LoadError
            error={error}
            notReadyPath="/api/v1/products"
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        )}

        {loading && !coverage && (
          <div id="tools-product-images-card-div-4" data-testid="tools-product-images-card-div-4" className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full" />
            ))}
          </div>
        )}

        {coverage && (
          <div id="tools-product-images-card-div-5" data-testid="tools-product-images-card-div-5" className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="สินค้าทั้งหมด"
              value={formatCount(coverage.total)}
              hint="จาก GET /api/v1/products (total)"
              icon={RiGalleryLine}
            />
            <StatCard
              label="มีรูปแล้ว"
              value={coverage.fieldSeen ? formatCount(coverage.withImage) : "—"}
              hint={
                coverage.fieldSeen
                  ? "image_path ไม่เป็น NULL"
                  : "API ที่รันอยู่ไม่ส่งฟิลด์นี้"
              }
              icon={RiImageDownloadLine}
            />
            <StatCard
              label="ยังไม่มีรูป"
              value={coverage.fieldSeen ? formatCount(missing) : "—"}
              hint={
                coverage.fieldSeen
                  ? "ในรายการที่สแกนแล้ว"
                  : "API ที่รันอยู่ไม่ส่งฟิลด์นี้"
              }
              icon={RiGalleryLine}
            />
          </div>
        )}

        {coverage && !coverage.fieldSeen && (
          <Alert variant="warning">
            <RiAlertLine className="h-4 w-4" />
            <AlertTitle>ยังนับรูปจาก API ไม่ได้</AlertTitle>
            <AlertDescription>
              Go API ที่ตอบอยู่ในตอนนี้ไม่ได้ส่งฟิลด์{" "}
              <code id="tools-product-images-card-code-7" data-testid="tools-product-images-card-code-7" className="font-mono">image_path</code> กลับมาในรายการสินค้า
              (น่าจะเป็น build ก่อนหน้าฟิลด์นี้) ตัวเลข &quot;มีรูปแล้ว&quot;
              จึงยังไม่ถูกต้อง — รีสตาร์ท backend แล้วกดรีเฟรชอีกครั้ง
              จำนวนไฟล์ที่มีอยู่จริงดูได้จากโฟลเดอร์{" "}
              <code id="tools-product-images-card-code-8" data-testid="tools-product-images-card-code-8" className="font-mono">backend/assets/product-images/</code>
            </AlertDescription>
          </Alert>
        )}

        {partial && coverage && coverage.fieldSeen && (
          <Alert variant="warning">
            <RiAlertLine className="h-4 w-4" />
            <AlertTitle>นับได้บางส่วน</AlertTitle>
            <AlertDescription>
              สแกนแล้ว {formatCount(coverage.scanned)} จาก{" "}
              {formatCount(coverage.total)} รายการ (หยุดที่ {MAX_PAGES} หน้า)
              — ตัวเลข &quot;มีรูปแล้ว&quot; จึงเป็นอย่างน้อย{" "}
              {formatCount(coverage.withImage)}
            </AlertDescription>
          </Alert>
        )}

        <div id="tools-product-images-card-div-6" data-testid="tools-product-images-card-div-6" className="space-y-2 text-sm text-muted-foreground">
          <p id="tools-product-images-card-p-1" className="tools-product-images-card-p-1" data-testid="tools-product-images-card-p-1">
            <code id="tools-product-images-card-code-3" data-testid="tools-product-images-card-code-3" className="font-mono">products.image_path</code>{" "}
            เก็บชื่อไฟล์ล้วน (ไม่รวม path) ตาม constraint{" "}
            <code id="tools-product-images-card-code-4" data-testid="tools-product-images-card-code-4" className="font-mono">products_image_path_safe</code> ส่วน{" "}
            <code id="tools-product-images-card-code-5" data-testid="tools-product-images-card-code-5" className="font-mono">image_url</code>{" "}
            ยังชี้ไปยังหน้าเว็บต้นทาง
          </p>
          <p id="tools-product-images-card-p-2" className="tools-product-images-card-p-2" data-testid="tools-product-images-card-p-2">
            ตั้ง <code id="tools-product-images-card-code-6" data-testid="tools-product-images-card-code-6" className="font-mono">PRODUCT_IMAGE_DIR</code>{" "}
            เมื่อ deploy ให้ API ชี้ไปที่โฟลเดอร์รูปใหม่
          </p>
        </div>

        <CommandBlock
          label="แปลงรูปใหม่เป็น webp"
          command="python imports/convert_product_images.py"
          note="รันจาก backend/ — แปลง jpg/png เป็น webp แล้วลบต้นฉบับ; ใช้ --keep-originals --max-edge 1600 ถ้าต้องการเก็บไฟล์เดิม"
        />

        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link data-testid="tools-product-images-card-Link-1" id="tools-product-images-card-Link-1" className="tools-product-images-card-Link-1" href="/products">
            ไปที่หน้าสินค้า
            <RiArrowRightLine className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}