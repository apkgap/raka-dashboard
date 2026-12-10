#!/usr/bin/env python3
"""Pull parcel tracking numbers out of the chat exports, without spending tokens.

Two sources, both local:
  1. message text in `messages/*.json` (already UTF-8) and the Facebook export
     under `facebook-gaponly26-*/your_facebook_activity/messages` (UTF-8 bytes
     that were decoded as Latin-1, so it needs a repair pass)
  2. optionally, OCR of `messages/media/*` images, when tesseract is installed

Text first on purpose. A tracking number is a long alphanumeric string with a
carrier prefix, so it is cheap to find in text and a vision model adds nothing.
Images are only worth OCR when the text has nothing, and a model that guesses a
digit is worse than no number at all.

Every hit is attributed to the thread it came from, so the importer can attach it
to the right order later.

Usage:
    python imports/extract_tracking_from_chats.py
    python imports/extract_tracking_from_chats.py --ocr --ocr-limit 50
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
MESSAGES = ROOT / "messages"
FB_MESSAGES = next(
    (p for p in ROOT.glob("facebook-*/your_facebook_activity/messages")),
    None,
)
OUT_DIR = Path(os.environ.get("TEMP", "/tmp")) / "customer-contact"
US = "Akp Gugap"

# Carrier shapes, narrow on purpose. A broad \d{12,} would collect order ids and
# phone numbers as if they were parcels.
PATTERNS = [
    ("spx", re.compile(r"\bSPX[A-Z]{0,3}\d{10,}\b", re.I)),
    ("thailandpost", re.compile(r"\bTH\d{20,}\b", re.I)),
    ("thailandpost_intl", re.compile(r"\b[A-Z]{2}\d{9}TH\b", re.I)),
    ("flash", re.compile(r"\bTH\d{4}[A-Z0-9]{4,}\b", re.I)),
    ("kerry_lex", re.compile(r"\bLEX[A-Z0-9]{8,}\b", re.I)),
    ("jnt", re.compile(r"\bJ[Tt]\d{10,}\b", re.I)),
    ("best_express", re.compile(r"\b[A-Z]{2}\d{9,}TH\b", re.I)),
    ("flash_kery", re.compile(r"\bKER[A-Z0-9]{6,}\b", re.I)),
]

NOISE = re.compile(r"(?:\d{1,3}(?:,\d{3})+|\b\d+\.\d{2}\b)")


def repair(text: str) -> str:
    """Undo the Latin-1 misdecode of the Facebook export."""
    try:
        return text.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return text


def bkk(value: str | int | None) -> str:
    if value is None:
        return ""
    if isinstance(value, int):
        value = datetime.fromtimestamp(value / 1000, tz=timezone.utc).isoformat()
    return value


def scan_codes(text: str) -> list[tuple[str, str]]:
    """Return (carrier, code) pairs found in one blob of text."""
    if not text or NOISE.fullmatch(text.strip()):
        return []
    found = []
    for carrier, pattern in PATTERNS:
        for match in pattern.findall(text):
            code = match.upper()
            if len(code) >= 12 or carrier in ("kerry_lex", "flash_kery"):
                found.append((carrier, code))
    return found


def iter_message_threads():
    """Yield (source, thread_name, [(sender, text, when)])."""
    for path in sorted(MESSAGES.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        rows = [
            (m.get("senderName", ""), m.get("text") or "", bkk(m.get("timestamp")))
            for m in data.get("messages", [])
        ]
        yield "messages", path.stem, rows, path.name

    if FB_MESSAGES is None:
        return
    for folder in ("inbox", "archived_threads"):
        base = FB_MESSAGES / folder
        if not base.is_dir():
            continue
        for thread in sorted(base.iterdir()):
            thread_file = thread / "message_1.json"
            if not thread_file.is_file():
                continue
            data = json.loads(thread_file.read_text(encoding="utf-8"))
            rows = [
                (
                    repair(m.get("sender_name", "")),
                    repair(m.get("content") or ""),
                    bkk(m.get("timestamp_ms")),
                )
                for m in data.get("messages", [])
            ]
            name = thread.name
            yield "facebook-export", name, rows, f"{folder}/{thread.name}"


def load_customers() -> tuple[dict[str, int], dict[str, int]]:
    """Read the DB through psql only for mapping; no writes."""
    by_thread: dict[str, int] = {}
    by_name: dict[str, int] = {}

    def psql(sql: str) -> list[list[str]]:
        out = subprocess.run(
            ["docker", "exec", "-i", "raka-pg", "psql", "-U", "postgres", "-d", "raka", "-AtF", "|", "-c", sql],
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        if out.returncode != 0:
            print("psql failed:", out.stderr.strip()[:300], file=sys.stderr)
            return []
        return [line.split("|") for line in out.stdout.splitlines() if line.strip()]

    for row in psql("select display_name, customer_id from chat_threads where customer_id is not null"):
        if len(row) == 2 and row[1]:
            by_thread[row[0].strip()] = int(row[1])
    for row in psql("select name, id from customers where deleted_at is null"):
        if len(row) == 2:
            by_name[row[0].strip()] = int(row[1])
    return by_thread, by_name


def ocr_image(path: Path) -> str:
    exe = shutil.which("tesseract")
    if not exe:
        return ""
    try:
        out = subprocess.run(
            [exe, str(path), "stdout", "--psm", "6", "-l", "eng"],
            capture_output=True,
            text=True,
            timeout=30,
        )
        return out.stdout if out.returncode == 0 else ""
    except Exception:
        return ""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ocr", action="store_true", help="also OCR images (needs tesseract)")
    parser.add_argument("--ocr-limit", type=int, default=200)
    args = parser.parse_args()

    by_thread, by_name = load_customers()
    rows: list[dict] = []
    seen: dict[str, str] = {}

    for source, thread_name, messages, thread_file in iter_message_threads():
        codes: list[dict] = []
        for sender, text, when in messages:
            for carrier, code in scan_codes(text):
                if code in seen:
                    continue
                seen[code] = thread_name
                codes.append(
                    {
                        "carrier": carrier,
                        "code": code,
                        "sender": sender,
                        "when": when,
                        "snippet": text[:200],
                    }
                )
        if not codes:
            continue

        base = thread_name.split("_")[0].strip()
        customer_id = by_thread.get(thread_name) or by_thread.get(base) or by_name.get(base)
        rows.append(
            {
                "source": source,
                "thread_file": thread_file,
                "chat_name": thread_name,
                "customer_id": customer_id,
                "codes": codes,
            }
        )

    ocr_stats = {"images": 0, "with_code": 0, "skipped": "no tesseract"}
    if args.ocr:
        ocr_stats = {"images": 0, "with_code": 0, "skipped": None}
        media = sorted((MESSAGES / "media").glob("*"))
        for path in media[: args.ocr_limit]:
            if path.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
                continue
            ocr_stats["images"] += 1
            text = ocr_image(path)
            if not text:
                continue
            found = [code for _, code in scan_codes(text) if code not in seen]
            if found:
                ocr_stats["with_code"] += 1
                for code in found:
                    seen[code] = path.name
                rows.append(
                    {
                        "source": "ocr",
                        "thread_file": path.name,
                        "chat_name": path.stem,
                        "customer_id": None,
                        "codes": [
                            {"carrier": "ocr", "code": code, "sender": "", "when": "", "snippet": text[:200]}
                            for code in found
                        ],
                    }
                )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "distinct_codes": len(seen),
        "threads": len(rows),
        "ocr": ocr_stats,
        "rows": rows,
    }
    (OUT_DIR / "tracking.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8"
    )

    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font

        book = Workbook()
        sheet = book.active
        sheet.title = "tracking"
        headers = ["source", "thread", "customer_id", "carrier", "tracking_no", "when", "snippet"]
        sheet.append(headers)
        for cell in sheet[1]:
            cell.font = Font(bold=True)
        for row in rows:
            for code in row["codes"]:
                sheet.append(
                    [
                        row["source"],
                        row["chat_name"],
                        row["customer_id"],
                        code["carrier"],
                        code["code"],
                        code["when"],
                        code["snippet"],
                    ]
                )
        widths = [16, 34, 12, 16, 34, 26, 60]
        for index, width in enumerate(widths, start=1):
            sheet.column_dimensions[chr(64 + index)].width = width
        sheet.freeze_panes = "A2"
        summary = book.create_sheet("summary")
        summary.append(["metric", "value"])
        summary["A1"].font = Font(bold=True)
        summary["B1"].font = Font(bold=True)
        summary.append(["distinct codes", len(seen)])
        summary.append(["threads with codes", len(rows)])
        summary.append(["rows matched to a customer", sum(1 for r in rows if r["customer_id"])])
        summary.append(["images OCR'd", ocr_stats["images"]])
        book.save(OUT_DIR / "tracking.xlsx")
    except ImportError:
        pass

    print(json.dumps({"distinct_codes": len(seen), "threads": len(rows), "ocr": ocr_stats}, ensure_ascii=False))
    print(f"written: {OUT_DIR / 'tracking.json'}")
    print(f"written: {OUT_DIR / 'tracking.xlsx'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())