"use client";

import { useState } from "react";
import { RiImageLine } from "@remixicon/react";

import { productImageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

export function ProductThumb({
  id,
  path,
  name,
  size = "sm",
}: {
  id?: string;
  path: string | null;
  name: string;
  size?: "sm" | "lg";
}) {
  const [broken, setBroken] = useState(false);
  const src = productImageUrl(path);
  const box = size === "lg" ? "h-32 w-32" : "h-10 w-10";

  if (!src || broken) {
    return (
      <div id={id ?? "products-product-thumb-div-1"} data-testid="products-product-thumb-div-1"
        className={cn(
          box,
          "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-muted/40 text-muted-foreground/70",
        )}
        aria-hidden
        title="ไม่มีรูปสินค้า"
      >
        <RiImageLine className={size === "lg" ? "h-8 w-8" : "h-4 w-4"} />
      </div>
    );
  }

  return (
    // A fixed-size thumbnail: next/image needs remote allow-listing and these
    // files are already compressed webp served by our own API.
    // eslint-disable-next-line @next/next/no-img-element
    <img id={id ?? "products-product-thumb-img-1"} data-testid="products-product-thumb-img-1"
      src={src}
      alt={name}
      loading="lazy"
      onError={() => setBroken(true)}
      className={cn(box, "shrink-0 rounded-md border object-cover")}
    />
  );
}
