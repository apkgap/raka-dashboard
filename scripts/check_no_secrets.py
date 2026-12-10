#!/usr/bin/env python3
"""Fail before a commit that would publish customer data or a credential.

Run it after `git add`, before `git commit`:

    python scripts/check_no_secrets.py

It exits 1 with the offending file and line, so a bad commit is impossible by
accident. Three classes of leak are checked, in the order they have actually
happened in this project:

  1. customer data files (chat exports, contact workbooks, DB dumps)
  2. credential literals (passwords, bearer tokens, API keys)
  3. personal data inside a file that is otherwise fine (Thai phone numbers and
     postal addresses in docs or fixtures)

Line 3 is intentionally narrow: it only fires on text that looks like a full Thai
mobile number or a house-number + postcode address, and it skips the migrations
and importer SQL, which describe shapes rather than real people.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

FORBIDDEN_PATHS = [
    r"^messages/",
    r"^facebook-",
    r"^data/customer-contacts/(?!README\.md)",
    r"^sales_report_fb_chats\.xlsx$",
    r"^customers\.txt$",
    r"\.dump$",
    r"\.backup$",
    r"^\.env$",
    r"\.local$",
]

SECRET_PATTERNS = [
    ("owner password", re.compile(r"ownerpass\d+", re.I)),
    ("pgadmin password", re.compile(r"Raka-[0-9a-f]{8,}", re.I)),
    ("bearer token", re.compile(r"Bearer\s+sk-[A-Za-z0-9]{10,}")),
    ("api key", re.compile(r"sk-sp-[A-Za-z0-9]{10,}")),
    ("password in dsn", re.compile(r"postgres://[^:\s]+:(?!<password>|test@|changeme)[^@\s]+@")),
]

# Thai mobile: 10 digits starting 0, optionally separated. A bare price or order
# id will not match because of the 0-prefix and the digit count.
PII_PATTERNS = [
    ("thai mobile", re.compile(r"\b0[689]\d[\s-]?\d{3}[\s-]?\d{4}\b")),
    ("thai address", re.compile(r"หมู่\s?\d+\s*(ต\.|ตำบล|แขวง).{0,40}(จ\.|จังหวัด|อำเภอ|เขต)\s?\S+.{0,20}\d{5}")),
]

# The personal-data pass runs on prose and data, not on code: a Go test or a UI
# placeholder legitimately contains a format example, while a markdown file or a
# JSON fixture is where a real phone number actually leaks.
DATA_FILES = re.compile(r"\.(md|markdown|txt|csv|json|ya?ml|log|xml)$")
SKIP_PII_FILES = re.compile(
    r"^(backend/migrations/|backend/imports/|docs/api-contract\.md$|CRUSH\.md$|scripts/check_no_secrets\.py$)"
)


def staged_files() -> list[str]:
    out = subprocess.run(["git", "ls-files", "--cached"], capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0:
        print("not a git repository", file=sys.stderr)
        return []
    return [line for line in out.stdout.splitlines() if line.strip()]


def main() -> int:
    files = staged_files()
    if not files:
        print("nothing staged")
        return 0

    problems: list[str] = []

    for path in files:
        for pattern in FORBIDDEN_PATHS:
            if re.search(pattern, path):
                problems.append(f"{path}: file must never be committed (customer data)")

        full = ROOT / path
        try:
            text = full.read_text(encoding="utf-8", errors="ignore")
        except (OSError, UnicodeError):
            continue

        if path.startswith("scripts/check_no_secrets.py"):
            continue

        for line_no, line in enumerate(text.splitlines(), start=1):
            for name, pattern in SECRET_PATTERNS:
                if pattern.search(line):
                    problems.append(f"{path}:{line_no}: {name}")
            if SKIP_PII_FILES.search(path) or not DATA_FILES.search(path):
                continue
            for name, pattern in PII_PATTERNS:
                if pattern.search(line):
                    problems.append(f"{path}:{line_no}: possible {name}")

    if not problems:
        print(f"clean: {len(files)} staged file(s), no customer data or credential found")
        return 0

    print(f"{len(problems)} problem(s) found — do not commit:\n")
    for problem in problems[:40]:
        print("  -", problem)
    if len(problems) > 40:
        print(f"  ... and {len(problems) - 40} more")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())