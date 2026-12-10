#!/usr/bin/env python3
"""Convert product images to WebP and repoint the manifests at the new files.

Every image the enrichment workers download lands as jpg or png. WebP keeps the
same visual result at a fraction of the bytes, which matters because these files
are served straight from the API and stored in the repo.

The script also rewrites `local_image_path` inside every manifest fragment, so
the importer keeps writing a path that exists. Originals are deleted after a
successful conversion unless --keep-originals is passed.

Usage:
    python imports/convert_product_images.py
    python imports/convert_product_images.py --keep-originals --max-edge 1600
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "product-images"
MANIFEST_DIRS = [ROOT / "data" / "products", ROOT / "data" / "products" / "specs"]
SOURCE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".bmp", ".tiff"}


def convert(path: Path, max_edge: int, quality: int) -> tuple[Path, int, int]:
    """Return (webp_path, original_bytes, webp_bytes)."""
    original_bytes = path.stat().st_size
    target = path.with_suffix(".webp")

    with Image.open(path) as image:
        image = image.convert("RGBA" if image.mode in ("RGBA", "LA", "P") else "RGB")
        width, height = image.size
        if max(width, height) > max_edge:
            ratio = max_edge / max(width, height)
            image = image.resize(
                (max(1, round(width * ratio)), max(1, round(height * ratio))),
                Image.LANCZOS,
            )
        image.save(target, "WEBP", quality=quality, method=6)

    return target, original_bytes, target.stat().st_size


def repoint_manifests(old_name: str, new_name: str) -> int:
    """Rewrite local_image_path references from one file name to another."""
    changed = 0
    if old_name == new_name:
        return changed
    for directory in MANIFEST_DIRS:
        if not directory.is_dir():
            continue
        for manifest in directory.glob("*.json"):
            text = manifest.read_text(encoding="utf-8")
            if old_name not in text:
                continue
            manifest.write_text(
                text.replace(old_name, new_name), encoding="utf-8"
            )
            changed += 1
    return changed


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--keep-originals", action="store_true")
    parser.add_argument("--max-edge", type=int, default=1200)
    parser.add_argument("--quality", type=int, default=82)
    args = parser.parse_args()

    if not IMAGES.is_dir():
        print(f"no image directory at {IMAGES}", file=sys.stderr)
        return 1

    converted = skipped = failed = 0
    before_total = after_total = 0

    for entry in sorted(IMAGES.iterdir()):
        if not entry.is_file() or entry.suffix.lower() not in SOURCE_EXTENSIONS:
            continue
        if entry.suffix.lower() == ".webp":
            skipped += 1
            continue
        try:
            target, before, after = convert(entry, args.max_edge, args.quality)
        except Exception as error:  # noqa: BLE001 - report and continue
            print(f"FAIL {entry.name}: {error}", file=sys.stderr)
            failed += 1
            continue

        changed = repoint_manifests(entry.name, target.name)
        if not args.keep_originals:
            entry.unlink()

        converted += 1
        before_total += before
        after_total += after
        saved = 0 if before == 0 else round((1 - after / before) * 100)
        print(f"{entry.name} -> {target.name}  {before // 1024}KB -> {after // 1024}KB ({saved}% off), {changed} manifest(s)")

    print(
        f"\nconverted {converted}, skipped {skipped}, failed {failed}; "
        f"{before_total // 1024}KB -> {after_total // 1024}KB"
    )
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())