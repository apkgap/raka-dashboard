"use client";

import { useEffect, useState } from "react";
import { RiCloseLine, RiDeleteBinLine, RiImageLine } from "@remixicon/react";

import {
  deleteOrderAttachment,
  listOrderAttachments,
  resolveAttachmentURL,
  uploadOrderAttachment,
  type OrderAttachment,
} from "@/lib/api/attachments";
import { formatKB } from "@/lib/image-compress";
import {
  OrderPhotosPicker,
  type PendingOrderPhoto,
} from "@/components/pos/order-photos-picker";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function OrderAttachmentsCard({
  orderRef,
  canWrite,
}: {
  orderRef: string | number;
  canWrite: boolean;
}) {
  const [items, setItems] = useState<OrderAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<PendingOrderPhoto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    listOrderAttachments(orderRef, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setItems(res);
          setError(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setItems([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [orderRef]);

  async function handleUploadPending(next: PendingOrderPhoto[]) {
    const added = next.filter((p) => !pending.some((old) => old.id === p.id));
    setPending(next);
    if (added.length === 0) return;

    setUploading(true);
    setError(null);
    try {
      for (const photo of added) {
        const saved = await uploadOrderAttachment(
          orderRef,
          photo.blob,
          photo.filename,
          "evidence",
        );
        setItems((cur) => [...cur, saved]);
        URL.revokeObjectURL(photo.previewUrl);
      }
      setPending([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "อัปโหลดรูปไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(attachmentId: number) {
    if (!window.confirm("ลบรูปภาพแนบนี้?")) return;
    setError(null);
    try {
      await deleteOrderAttachment(orderRef, attachmentId);
      setItems((cur) => cur.filter((a) => a.id !== attachmentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "ลบรูปไม่สำเร็จ");
    }
  }

  return (
    <Card id="order-attachments-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <RiImageLine className="h-4 w-4 text-muted-foreground" aria-hidden />
          รูปภาพ / หลักฐาน ({items.length})
        </CardTitle>
        <CardDescription>
          รูปภาพจะถูกบีบเป็น WebP ≤ 100 KB อัตโนมัติก่อนบันทึก
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <p className="text-xs text-muted-foreground">กำลังโหลดรูปแนบ...</p>
        ) : items.length === 0 ? (
          <p className="text-xs text-muted-foreground">ยังไม่มีรูปภาพแนบในออเดอร์นี้</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((item) => {
              const src = resolveAttachmentURL(item.url);
              return (
                <div
                  key={item.id}
                  className="group relative overflow-hidden rounded-lg border border-border bg-muted/30"
                >
                  <button
                    type="button"
                    onClick={() => setZoomUrl(src)}
                    className="block aspect-square w-full overflow-hidden"
                    aria-label="ดูรูปขนาดเต็ม"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`หลักฐานออเดอร์ ${item.id}`}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </button>
                  {canWrite ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="ลบรูป"
                      onClick={() => void handleDelete(item.id)}
                      className="absolute right-1.5 top-1.5 h-7 w-7 rounded-full bg-background/90 text-destructive shadow-sm hover:bg-background"
                    >
                      <RiDeleteBinLine className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  ) : null}
                  <div className="px-2 py-1 text-[11px] text-muted-foreground tabular-nums">
                    {formatKB(item.size)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {canWrite ? (
          <OrderPhotosPicker
            photos={pending}
            onChange={(next) => void handleUploadPending(next)}
            disabled={uploading}
          />
        ) : null}

        {error ? <p className="text-xs text-destructive">{error}</p> : null}

        {zoomUrl ? (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setZoomUrl(null)}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <button
              type="button"
              aria-label="ปิดรูปภาพ"
              onClick={() => setZoomUrl(null)}
              className="absolute right-4 top-4 rounded-full bg-background/90 p-2 text-foreground shadow-lg"
            >
              <RiCloseLine className="h-5 w-5" aria-hidden />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomUrl}
              alt="รูปหลักฐานขนาดเต็ม"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
