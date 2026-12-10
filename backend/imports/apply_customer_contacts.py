#!/usr/bin/env python3
"""Merge the two chat-extraction staging files into customers + meta fields.

Sources (written by two agents, verified against the raw exports):
  %TEMP%\\customer-contact\\staging-a.json  — 216 threads from messages/
  %TEMP%\\customer-contact\\staging-b.json  — 76 threads from the Facebook export

Rules, so a merge never overwrites better data:
  - a customer with no phone gets the highest-confidence phone; an existing
    phone is kept and any difference is reported, not replaced
  - the same for meta `address`, `province`, `postcode`
  - a row that names several phones or addresses (a broker thread, a vendor)
    is written only when its confidence is high and it names exactly one value,
    because picking one of five addresses would be a guess
  - every write goes through an audit_log row

Dry run by default. `--apply` is the only way to write.

Usage:
    python imports/apply_customer_contacts.py
    python imports/apply_customer_contacts.py --apply
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
from collections import defaultdict
from pathlib import Path

STAGING = Path(os.environ.get("TEMP", "/tmp")) / "customer-contact"
META_KEYS = ("address", "province", "postcode")
RANK = {"high": 3, "medium": 2, "low": 1}


def psql(sql: str) -> list[list[str]]:
    out = subprocess.run(
        ["docker", "exec", "-i", "raka-pg", "psql", "-U", "postgres", "-d", "raka", "-AtF", "|", "-c", sql],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if out.returncode != 0:
        raise SystemExit(f"psql failed: {out.stderr.strip()[:400]}")
    return [line.split("|") for line in out.stdout.splitlines() if line.strip()]


def sql_quote(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def load_rows() -> list[dict]:
    rows: list[dict] = []
    for name in ("staging-a.json", "staging-b.json"):
        path = STAGING / name
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for row in data["rows"]:
            row["_source"] = name
            rows.append(row)
    return rows


def best_per_customer(rows: list[dict]) -> dict[int, dict]:
    """Keep the highest-confidence single-valued row per customer."""
    chosen: dict[int, dict] = {}
    for row in rows:
        cid = row.get("customer_id")
        if not cid:
            continue
        phones = [p for p in row.get("phones") or [] if p]
        address = (row.get("address_raw") or "").strip()
        if len(phones) > 1 or (address and len({e.get("snippet", "")[:40] for e in row.get("evidence", [])}) > 2):
            continue
        if not phones and not address:
            continue
        current = chosen.get(cid)
        if current is None or RANK.get(row["confidence"], 0) > RANK.get(current["confidence"], 0):
            chosen[cid] = row
    return chosen


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    rows = load_rows()
    chosen = best_per_customer(rows)

    existing = {
        int(r[0]): {"name": r[1], "phone": r[2], "meta": {}}
        for r in psql("select id, name, coalesce(phone,'') from customers where deleted_at is null")
    }
    # One JSON object per line: a meta value can contain newlines, so a
    # delimiter-split read would corrupt Thai addresses.
    for line in psql(
        "select json_build_object('cid', v.customer_id, 'key', f.key, 'value', v.value #>> '{}')::text "
        "from customer_meta_values v join customer_meta_fields f on f.id = v.field_id"
    ):
        record = json.loads(line[0] if len(line) == 1 else "|".join(line))
        cid = int(record["cid"])
        if cid in existing:
            existing[cid]["meta"][record["key"]] = record["value"]

    statements: list[str] = []
    report = defaultdict(int)
    conflicts: list[str] = []

    for cid, row in sorted(chosen.items()):
        current = existing.get(cid)
        if current is None:
            report["customer missing"] += 1
            continue

        phones = [p for p in row.get("phones") or [] if p]
        if phones:
            phone = phones[0]
            if not current["phone"]:
                statements.append(
                    f"update customers set phone = {sql_quote(phone)}, updated_at = now() where id = {cid};"
                )
                statements.append(
                    "insert into audit_log (action, entity, entity_id, before, after) values "
                    f"('customer.contact_backfill','customers','{cid}',"
                    f"jsonb_build_object('phone',null),jsonb_build_object('phone',{sql_quote(phone)},'source',{sql_quote(row['_source'])}));"
                )
                report["phone written"] += 1
            elif current["phone"] != phone:
                conflicts.append(f"phone cid {cid} {current['name']}: kept {current['phone']}, chat says {phone}")
                report["phone conflict"] += 1

        parts = row.get("address_parts") or {}
        values = {
            "address": (row.get("address_raw") or "").strip(),
            "province": (parts.get("province") or "").strip(),
            "postcode": (parts.get("postcode") or "").strip(),
        }
        for key in META_KEYS:
            value = values[key]
            if not value:
                continue
            if current["meta"].get(key):
                if current["meta"][key].strip() != value:
                    conflicts.append(f"{key} cid {cid} {current['name']}: kept existing value")
                    report[f"{key} conflict"] += 1
                continue
            statements.append(
                "insert into customer_meta_values (customer_id, field_id, value) "
                f"select {cid}, id, to_jsonb({sql_quote(value)}::text) from customer_meta_fields where key = {sql_quote(key)} "
                "on conflict (customer_id, field_id) do nothing;"
            )
            statements.append(
                "insert into audit_log (action, entity, entity_id, before, after) values "
                f"('customer.meta_backfill','customers','{cid}',null,"
                f"jsonb_build_object('key',{sql_quote(key)},'value',{sql_quote(value)},'source',{sql_quote(row['_source'])}));"
            )
            report[f"{key} written"] += 1

    print(json.dumps({"rows": len(rows), "customers selected": len(chosen), "report": report}, ensure_ascii=False, indent=1))
    if conflicts:
        print(f"\n{len(conflicts)} conflict(s), existing data kept:")
        for line in conflicts[:20]:
            print("  -", line)

    sql_path = STAGING / "apply-contacts.sql"
    sql_path.write_text("BEGIN;\n" + "\n".join(statements) + "\nCOMMIT;\n", encoding="utf-8")
    print(f"\n{len(statements)} statement(s) written to {sql_path}")

    if args.apply:
        subprocess.run(
            ["docker", "exec", "-i", "raka-pg", "psql", "-U", "postgres", "-d", "raka", "-q", "-v", "ON_ERROR_STOP=1"],
            stdin=sql_path.open("rb"),
            check=True,
        )
        print("applied")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())