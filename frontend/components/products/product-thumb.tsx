"use client";

import { useState } from "react";

import { productImageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

export function ProductThumb({
  path,
  name,
  size = "sm",
}: {
  path: string | null;
  name: string;
  size?: "sm" | "lg";
}) {
  const [broken, setBroken] = useState(false);
  const src = productImageUrl(path);
  const box = size === "lg" ? "h-32 w-32" : "h-10 w-10";

  if (!src || broken) {
    return (
      <div id="products-product-thumb-div-1" data-testid="products-product-thumb-div-1"
        className={cn(
          box,
          "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed px-1 text-center text-xs leading-[1.1] text-muted-foreground",
        )}
        aria-hidden
      >
        ไม่มีรูป
      </div>
    );
  }

  return (
    // A fixed-size thumbnail: next/image needs remote allow-listing and these
    // files are already compressed webp served by our own API.
    // eslint-disable-next-line @next/next/no-img-element
    <img id="products-product-thumb-img-1" data-testid="products-product-thumb-img-1"
      src={src}
      alt={name}
      loading="lazy"
      onError={() => setBroken(true)}
      className={cn(box, "shrink-0 rounded-md border object-cover")}
    />
  );
}
