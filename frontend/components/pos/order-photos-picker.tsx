"use client";

import { useRef, useState } from "react";
import {
  RiCameraLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiImageAddLine,
  RiLoader4Line,
} from "@remixicon/react";

import {
  compressImageToWebp,
  formatKB,
  type CompressedImage,
} from "@/lib/image-compress";
import { Button } from "@/components/ui/button";

export type PendingOrderPhoto = CompressedImage & {
  id: string;
};

const MAX_PHOTOS = 5;

export function OrderPhotosPicker({
  photos,
  onChange,
  disabled = false,
}: {
  photos: PendingOrderPhoto[];
  onChange: (next: PendingOrderPhoto[]) => void;
  disabled?: boolean;
}) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`แนบได้สูงสุด ${MAX_PHOTOS} รูปต่อออเดอร์`);
      return;
    }

    const picked = Array.from(fileList).slice(0, remaining);
    setCompressing(true);
    try {
      const added: PendingOrderPhoto[] = [];
      for (const file of picked) {
        if (!file.type.startsWith("image/")) {
          setError("เลือกได้เฉพาะไฟล์รูปภาพเท่านั้น");
          continue;
        }
        const compressed = await compressImageToWebp(file);
        added.push({
          ...compressed,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        });
      }
      if (added.length > 0) {
        onChange([...photos, ...added]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "บีบอัดรูปภาพไม่สำเร็จ");
    } finally {
      setCompressing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removePhoto(id: string) {
    const target = photos.find((p) => p.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onChange(photos.filter((p) => p.id !== id));
  }

  const full = photos.length >= MAX_PHOTOS;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
          disabled={disabled || compressing || full}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
          disabled={disabled || compressing || full}
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || compressing || full}
          onClick={() => cameraInputRef.current?.click()}
          className="h-10 flex-1 gap-2 sm:flex-none"
        >
          {compressing ? (
            <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <RiCameraLine className="h-4 w-4" aria-hidden />
          )}
          ถ่ายรูป
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || compressing || full}
          onClick={() => fileInputRef.current?.click()}
          className="h-10 flex-1 gap-2 sm:flex-none"
        >
          <RiImageAddLine className="h-4 w-4" aria-hidden />
          เลือกรูปจากเครื่อง
        </Button>

        <span className="text-xs text-muted-foreground tabular-nums">
          {photos.length}/{MAX_PHOTOS} รูป · บีบเป็น WebP ≤ 100 KB อัตโนมัติ
        </span>
      </div>

      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      {photos.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="group relative overflow-hidden rounded-lg border border-border bg-muted/30"
            >
              <button
                type="button"
                onClick={() => setZoomUrl(photo.previewUrl)}
                className="block aspect-square w-full overflow-hidden"
                aria-label="ดูรูปขนาดเต็ม"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.previewUrl}
                  alt={photo.filename}
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
              </button>
              <button
                type="button"
                onClick={() => removePhoto(photo.id)}
                disabled={disabled}
                aria-label="ลบรูป"
                className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-background/90 text-destructive shadow-sm transition hover:bg-background"
              >
                <RiDeleteBinLine className="h-3.5 w-3.5" aria-hidden />
              </button>
              <div className="truncate px-2 py-1 text-[11px] text-muted-foreground tabular-nums">
                WebP · {formatKB(photo.compressedBytes)}
              </div>
            </div>
          ))}
        </div>
      ) : null}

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
            alt="ตัวอย่างรูปแนบ"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
          />
        </div>
      ) : null}
    </div>
  );
}
