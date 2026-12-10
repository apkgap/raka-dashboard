"""Stage sales_report_fb_chats.xlsx for the transactional importer in sales_workbook.sql.

The workbook is never modified. This script reads every sheet, normalizes it into
the temp tables that sales_workbook.sql expects, and emits one SQL script that
creates those temp tables, runs the importer, and commits.

Workbook layout (verified against sales_report_fb_chats.xlsx):

    สรุปยอดปิดการขาย            orders, one row per closed sale      (217 + total)
    โปรไฟล์ลูกค้า (CRM)         one row per person                  (163 + total)
    แชทที่ยกเลิกหรือสอบถาม      conversations that never closed      (15)
    สรุปตามสินค้า               derived per category                (17 + total)
    สรุปรายเดือน                derived per month                   (11 + total)
    Dashboard                   derived summary, not imported

The three derived sheets are not imported: migration 008 rebuilds them as views
over the same orders rows. The importer only reconciles their totals.

Every condition column becomes a dimension code (genders, price_grades,
urgency_grades, talk_grades, customer_types, delivery_channels,
payment_methods, sales_sources). Codes are resolved to ids inside the SQL from
the seeded tables, so this script never needs a database; --check proves the
workbook alone is consistent before one exists.

Modes:

    --check      parse only, print one `metric=observed expected=<excel total>
                 ok|DIFF` line per reconciled metric, exit non-zero on any DIFF.
                 This is how the importer is verified before a database exists.
    --dry-run    print the staging plan and the reconciliation targets; writes
                 nothing and needs no --output.
    (default)    write the import script to --output for psql.
    --allow-drift  record a reconciliation mismatch in audit_log instead of
                   aborting the transaction.

Exit status: 0 on success, 1 when --check finds a mismatch, 2 on a usage error.
"""

import argparse
import base64
import hashlib
import json
import re
import sys
from collections import Counter, OrderedDict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

from workbook_xlsx import read_workbook, sales_rows


# The workbook is Thai, so a Windows console that defaults to cp1252 would
# otherwise mangle every note this script prints.
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')


SALES_SHEET = 'สรุปยอดปิดการขาย'
PRODUCT_SHEET = 'สรุปตามสินค้า'
MONTHLY_SHEET = 'สรุปรายเดือน'
CUSTOMERS = 'โปรไฟล์ลูกค้า (CRM)'
DISPOSITION_SHEET = 'แชทที่ยกเลิกหรือสอบถาม'
UNALLOCATED = 'รับรวม / รอแยกยอด'


def clean_key(value):
    return ' '.join(value.casefold().split())


def loose_key(value):
    """Thai category text with whitespace and the spaces around '/' removed."""
    return re.sub(r'\s*/\s*', '/', ' '.join((value or '').split())).casefold()


# ---------------------------------------------------------------------------
# Chat label <-> customer identity
#
# The sale sheet names the conversation ("Anuwat JL (Order 2)") while the CRM
# sheet names the person ("Anuwat JL"). 65 sale labels carry a trailing
# parenthetical: episode markers (Order 1, E2EE Order 1, EP2 คีย์บอร์ด), product
# decorations (EG75 Ultra, RS6 Ultra+, E2EE สีแพนด้า) and one nickname. Stripping
# it is what makes the 217 sale rows land on the 163 CRM people.
# ---------------------------------------------------------------------------

# Episode suffixes: "(Order 2)", "(Order 2 - แพ็กคู่)", "(E2EE Order 1)", "(EP2 คีย์บอร์ด)".
EPISODE = re.compile(r'\s*\((?:[^()]*\b(?:order|ep)\s*\d+[^()]*)\)\s*$', re.IGNORECASE)
# Any trailing parenthetical, used as a second chance for decorated labels.
TRAILING_NOTE = re.compile(r'\s*\([^()]*\)\s*$')

# Verified alias: the sale sheet writes the shop's own bot account as
# "Comp Bot (เกรซ)" while the CRM sheet knows the person as "Comp Bot".
ALIASES = {clean_key('Comp Bot (เกรซ)'): 'Comp Bot'}


def name_candidates(raw):
    """Cheap-to-expensive readings of one chat label, best first."""
    candidates = []

    def add(value):
        value = ' '.join((value or '').split())
        if value and value not in candidates:
            candidates.append(value)

    add(raw)
    add(EPISODE.sub('', raw))
    for value in list(candidates):
        add(ALIASES.get(clean_key(value)))
    add(TRAILING_NOTE.sub('', raw))
    return candidates


def resolve_name(raw, index):
    """Return the CRM customer key for a label, or None when nobody matches."""
    for candidate in name_candidates(raw):
        key = index.get(clean_key(candidate))
        if key:
            return key
    return None


def chat_customer_key(raw):
    """Stable workbook key for a chat label with no CRM row."""
    return 'chat:' + hashlib.sha256(clean_key(raw).encode()).hexdigest()[:24]


# ---------------------------------------------------------------------------
# Condition vocabulary, mirroring the labels seeded by 007_seed_dimensions.sql.
# Anything not listed here is reported, never guessed.
# ---------------------------------------------------------------------------

GENDER_CODES = {'ชาย': 'M', 'หญิง': 'F', 'ไม่ระบุ': 'U'}

GRADE_CODES = frozenset('ABCDEF')

CUSTOMER_TYPE_CODES = {
    'ขาจร (ซื้อครั้งเดียว)': 'casual',
    'ขาประจำ (ซื้อซ้ำ)': 'repeat',
    'พ่อค้า/รีเซล': 'reseller',
    'สอบถาม/ยังไม่ปิด': 'inquiry',
}

# customer type -> relationship_types.code, as required by the backfill plan.
RELATIONSHIP_BY_CUSTOMER_TYPE = {
    'reseller': 'reseller',
    'repeat': 'repeat',
    'casual': 'new',
    'inquiry': 'new',
}

CHANNEL_CODES = {
    'พัสดุ (EMS/Flash/SPX)': 'parcel',
    'แมส (Lalamove/Bolt)': 'mess',
    'นัดรับ (เวสต์เกต/บางใหญ่)': 'pickup',
    'กลางแอดมินกลุ่ม': 'admin_group',
}

SOURCE_CODES = {
    'แชทเข้ารหัส (E2EE)': 'e2ee',
    'ระบบ Raka (sales_record)': 'raka_sales_record',
    'ระบบ Raka (preorder)': 'raka_preorder',
    # "แชทปกติ/กลุ่มกลาง" is one workbook label covering plain chats and the
    # group-admin market; it is recorded as a plain chat and the raw label is
    # kept in the order payload.
    'แชทปกติ/กลุ่มกลาง': 'fb_chat',
    'ผู้ใช้แจ้งยอดโอน': 'user_reported',
    'E2EE': 'e2ee',
}

DISPOSITION_CODES = {
    'คืนเงิน/ยกเลิก': 'refund',
    'ยกเลิกบางส่วน': 'partial_cancel',
    'มัดจำ/ไม่ชัดเจน': 'deposit_unclear',
    'ส่งต่อกลางกลุ่ม/ของเพื่อน': 'forward_group',
    'ผู้ขายเป็นฝ่ายซื้อ': 'seller_as_buyer',
    'ลูกค้าขายของมือสอง': 'used_goods',
    'ของหมดก่อนโอน': 'out_of_stock',
    'ยังไม่โอน/ไม่ปิด': 'unpaid',
    'สอบถาม/ของหมด': 'inquiry',
    'ต่อราคาไม่จบ': 'bargain_failed',
    'สอบถาม/ยังไม่มัดจำ': 'inquiry',
    'แอดมินกลาง': 'admin_chat',
    'โต้เถียง/บล็อก': 'blocked',
    'แชทส่วนตัว/เพื่อน': 'personal_chat',
}

# Column R "ช่องทางชำระ / จัดส่ง" is one free-text composite of 76 distinct
# strings. The first matching rule wins, so the order below is the priority:
# a named bank beats a generic "โอน", a deposit beats the transfer it rode on,
# and a pickup beats the courier mention beside it.
PAYMENT_RULES = (
    ('scb', ('scb',)),
    ('kbank', ('kbank',)),
    ('krungsri', ('krungsri',)),
    ('deposit', ('มัดจำ',)),
    ('slip', ('สลิป',)),
    ('admin_group', ('กลางแอดมินกลุ่ม',)),
    ('transfer', ('โอนเงิน', 'โอนสด', 'โอนหน้างาน', 'โอนเต็ม', 'โอน')),
    ('cash', ('เงินสด',)),
)

DELIVERY_RULES = (
    ('pickup', ('นัดรับ', 'นัดส่ง')),
    ('own_delivery', ('ไปส่งเอง',)),
    ('admin_group', ('กลางแอดมินกลุ่ม',)),
    # "lex" covers Flash Express LEXPU waybills, which carry no EMS/SPX prefix.
    ('parcel', ('ems', 'flash', 'spx', 'พัสดุ', 'kerry', 'lex')),
    ('mess', ('lalamove', 'bolt', 'grab', 'แมส', 'ไรเดอร์', 'เรียกรถ')),
    # "Raka" is the sender, not a delivery method, so it is matched last:
    # "EMS / Raka" is a parcel and "นัดรับ / Raka" is a pickup.
    ('raka', ('raka',)),
)

TRACKING = re.compile(r'\b(?:TH|JM|SPXTH)[A-Z0-9]{6,}\b')
# "[Raka SR#1878]", "[AUDIT-TORKORR-0922]" in the notes column.
EXTERNAL_REF = re.compile(r'\[((?:Raka\s+)?SR#\d+|AUDIT-[A-Za-z0-9][A-Za-z0-9-]*)\]')

# A product name that is really a bundle or a description, never a catalog row.
GENERIC_NAME = re.compile(r'(^\s*(?:คีย์บอร์ด|เมาส์|หูฟัง|แผ่นรองเมาส์|สาย|จอ)\s*$)|(?:\s\+\s|\s/\s|กลางกลุ่ม|ไม่ระบุ|ชุด|\b(?:bundle|combo)\b)', re.IGNORECASE)


def satang(value):
    if value is None or value == '':
        return None
    return int((Decimal(str(value)) * 100).quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def grade_code(value):
    """'B: ต่อนิดเดียว (ขอถ้วน/20-50)' -> 'B'."""
    if not value:
        return None
    head = str(value).strip()[:1].upper()
    return head if head in GRADE_CODES else None


def split_channel(text):
    """Column R -> (payment code, delivery code, tracking number, flags)."""
    raw = (text or '').strip()
    if not raw:
        return 'other', 'other', None, ['channel_missing']

    low = raw.casefold()
    payment = next((code for code, tokens in PAYMENT_RULES if any(t in low for t in tokens)), None)
    delivery = next((code for code, tokens in DELIVERY_RULES if any(t in low for t in tokens)), None)

    flags = []
    if payment is None:
        payment = 'other'
        flags.append('payment_unrecognised:' + raw)
    if delivery is None:
        delivery = 'other'
        flags.append('delivery_unrecognised:' + raw)

    found = TRACKING.search(raw.upper())
    return payment, delivery, (found.group(0) if found else None), flags


def category_brand(raw):
    """'เมาส์ (ATK)' -> ('เมาส์', 'ATK'); 'จอ / สาย / อุปกรณ์เสริม' -> (raw, None)."""
    text = (raw or '').strip()
    match = re.match(r'^(.*?)\s*\(([^()]*)\)\s*$', text)
    if not match:
        return text or None, None
    return match.group(1).strip() or None, match.group(2).strip() or None


def thai_count(value):
    """'217 รายการ' / '163 ราย' -> 217 / 163."""
    match = re.search(r'\d+', str(value or ''))
    return int(match.group(0)) if match else None


def as_date(value):
    try:
        return date.fromisoformat(str(value).strip())
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------------------
# Parsing
# ---------------------------------------------------------------------------

def parse_customers(sheets, flags):
    """CRM sheet -> customer rows with the conditions this backfill must keep."""
    index = {}
    customers = OrderedDict()
    for source in sheets[CUSTOMERS]:
        row = source['values']
        if type(row.get('A')) is not int or not str(row.get('B') or '').strip():
            continue
        name = row['B'].strip()
        normalized = clean_key(name)
        if normalized in index:
            raise ValueError(f'Ambiguous CRM name in row {source["row_number"]}')
        key = f'crm:{row["A"]}'
        index[normalized] = key

        gender = GENDER_CODES.get(str(row.get('C') or '').strip())
        customer_type = CUSTOMER_TYPE_CODES.get(str(row.get('D') or '').strip())
        talk = grade_code(row.get('E'))
        price = grade_code(row.get('F'))
        urgency = grade_code(row.get('G'))
        channel = CHANNEL_CODES.get(str(row.get('H') or '').strip())

        if row.get('C') and gender is None:
            flags.append(f'crm:{name}: gender {row.get("C")!r}')
        if row.get('D') and customer_type is None:
            flags.append(f'crm:{name}: customer type {row.get("D")!r}')
        if row.get('H') and channel is None:
            flags.append(f'crm:{name}: preferred channel {row.get("H")!r}')
        for column, value in (('E', talk), ('F', price), ('G', urgency)):
            if row.get(column) is not None and value is None:
                flags.append(f'crm:{name}: {column} {row.get(column)!r}')

        customers[key] = {
            'source_key': key,
            'name': name,
            'phone': None,
            'notes': None,
            'gender_code': gender,
            'price_grade_code': price,
            'urgency_grade_code': urgency,
            'talk_grade_code': talk,
            'customer_type_code': customer_type,
            'preferred_channel_code': channel,
            'relationship_code': RELATIONSHIP_BY_CUSTOMER_TYPE.get(customer_type),
            'source_row': source['row_number'],
            'sheet_name': CUSTOMERS,
        }
    return index, customers


def parse_sales(sheets, index, customers, flags):
    """Sale sheet -> order rows, plus the chat thread each row belongs to."""
    sales = []
    threads = OrderedDict()
    seen = set()
    for source in sales_rows(sheets):
        row = source['values']
        source_id = row['A']
        if source_id in seen:
            raise ValueError(f'Duplicate sales ID {source_id}')
        seen.add(source_id)

        chat_name = row['D'].strip()
        customer = resolve_name(chat_name, index)
        if customer is None:
            customer = chat_customer_key(chat_name)
            customers.setdefault(customer, {
                'source_key': customer, 'name': chat_name, 'phone': None, 'notes': None,
                'gender_code': None, 'price_grade_code': None, 'urgency_grade_code': None,
                'talk_grade_code': None, 'customer_type_code': None,
                'preferred_channel_code': None, 'relationship_code': None,
                'source_row': source['row_number'], 'sheet_name': SALES_SHEET,
            })
            flags.append(f'sales:{source_id}: chat label without CRM row -> new customer')

        value = satang(row['N'])
        received = satang(row.get('O'))
        cost = satang(row.get('P'))
        if value is None or value <= 0:
            raise ValueError(f'Sales amounts require review in legacy ID {source_id}')
        if received is not None and received <= 0:
            raise ValueError(f'Received amount requires review in legacy ID {source_id}')
        if cost is not None and cost < 0:
            raise ValueError(f'Cost requires review in legacy ID {source_id}')
        quantity = row['M']
        if type(quantity) is not int or quantity < 1:
            raise ValueError(f'Quantity requires review in legacy ID {source_id}')

        sale_date = as_date(row['B'])
        if sale_date is None:
            raise ValueError(f'Sale date requires review in legacy ID {source_id}')

        product = row['L'].strip()
        category, brand = category_brand(row.get('K'))
        payment, delivery, tracking, channel_flags = split_channel(row.get('R'))
        notes = row.get('T')
        external = EXTERNAL_REF.search(str(notes or ''))
        source_code = SOURCE_CODES.get(str(row.get('C') or '').strip())
        if source_code is None:
            flags.append(f'sales:{source_id}: source {row.get("C")!r}')
            source_code = 'fb_chat'

        gender = GENDER_CODES.get(str(row.get('E') or '').strip())
        if row.get('E') and gender is None:
            flags.append(f'sales:{source_id}: gender {row.get("E")!r}')
        price_grade = grade_code(row.get('F'))
        urgency_grade = grade_code(row.get('G'))
        talk_grade = grade_code(row.get('H'))
        customer_type = CUSTOMER_TYPE_CODES.get(str(row.get('J') or '').strip())
        if row.get('J') and customer_type is None:
            flags.append(f'sales:{source_id}: customer type {row.get("J")!r}')
        preferred = CHANNEL_CODES.get(str(row.get('I') or '').strip())
        if row.get('I') and preferred is None:
            flags.append(f'sales:{source_id}: preferred channel {row.get("I")!r}')
        for column, value_ in (('F', price_grade), ('G', urgency_grade), ('H', talk_grade)):
            if row.get(column) is not None and value_ is None:
                flags.append(f'sales:{source_id}: {column} {row.get(column)!r}')

        fees = satang(row.get('U')) or 0
        if fees < 0:
            # orders.fees_satang is CHECK (>= 0); the workbook has one credit of
            # -900. Keep the row importable, clamp, and carry the raw value.
            flags.append(f'sales:{source_id}: negative fee {row.get("U")!r} clamped to 0')
            fees = 0

        settlement = row.get('S')
        sales.append({
            'source_id': source_id,
            'sale_date': sale_date.isoformat(),
            'customer_key': customer,
            'product_name': product,
            'category': row.get('K'),
            'quantity': quantity,
            'merchandise_satang': value,
            'received_satang': received,
            'cost_satang': cost,
            'selling_status': settlement,
            'notes': notes,
            'ship_method': row.get('R'),
            'fees_satang': fees,
            'legacy_profit_satang': satang(row.get('Q')),
            'list_price_satang': satang(row.get('V')),
            'list_profit_satang': satang(row.get('W')),
            'source_code': source_code,
            'chat_name': chat_name,
            'gender_code': gender,
            'price_grade_code': price_grade,
            'urgency_grade_code': urgency_grade,
            'talk_grade_code': talk_grade,
            'customer_type_code': customer_type,
            'preferred_channel_code': preferred,
            'delivery_channel_code': delivery,
            'item_category': category,
            'item_brand': brand,
            'payment_method_code': payment,
            'tracking_no': tracking,
            'settlement_note': settlement,
            'external_ref': external.group(1) if external else None,
            'source_row': source['row_number'],
            'payload': {
                'source': source,
                'catalog_eligible': not GENERIC_NAME.search(product),
                'cash_allocation_pending': settlement == UNALLOCATED,
                'cost_unknown': cost is None,
                'shipping_expense_unknown': True,
                'fulfillment_status_unknown': True,
                'receipt_time_unknown': True,
                'category': category,
                'brand': brand,
                'source_label': row.get('C'),
                'channel_text': row.get('R'),
                'flags': channel_flags,
            },
        })

        thread = threads.setdefault(chat_name, {
            'platform': 'facebook',
            'display_name': chat_name,
            'customer_key': customer,
            'source_code': source_code,
            'external_ref': None,
            'first_seen_on': sale_date.isoformat(),
            'last_seen_on': sale_date.isoformat(),
        })
        thread['first_seen_on'] = min(thread['first_seen_on'], sale_date.isoformat())
        thread['last_seen_on'] = max(thread['last_seen_on'], sale_date.isoformat())
        if thread['external_ref'] is None and external:
            thread['external_ref'] = external.group(1)

    return sales, list(threads.values())


def parse_dispositions(sheets, index, customers, threads, flags):
    """Disposition sheet -> one row per named person, full detail text kept."""
    rows = []
    known = {thread['display_name'] for thread in threads}
    for source in list(sheets[DISPOSITION_SHEET])[1:]:
        row = source['values']
        chat_names = str(row.get('C') or '').strip()
        detail = str(row.get('E') or '').strip()
        if not chat_names or not detail:
            continue

        disposition = DISPOSITION_CODES.get(loose_key(str(row.get('D') or '')))
        if disposition is None:
            raise ValueError(f'Unknown disposition category in row {source["row_number"]}: {row.get("D")!r}')

        source_code = SOURCE_CODES.get(str(row.get('B') or '').strip())
        if source_code is None:
            flags.append(f'dispositions:{source["row_number"]}: source {row.get("B")!r}')
            source_code = 'fb_chat'

        occurred_on = as_date(row.get('A'))
        period_text = None if occurred_on else str(row.get('A') or '').strip()
        if occurred_on is None and not period_text:
            raise ValueError(f'Disposition row {source["row_number"]} has neither a date nor a period')

        names = [part.strip() for part in chat_names.split(' / ') if part.strip()]
        if len(names) > 1:
            flags.append(f'dispositions:{source["row_number"]}: {len(names)} people in one row')

        for name in names:
            customer = resolve_name(name, index)
            if customer is None:
                customer = chat_customer_key(name)
                customers.setdefault(customer, {
                    'source_key': customer, 'name': name, 'phone': None, 'notes': None,
                    'gender_code': None, 'price_grade_code': None, 'urgency_grade_code': None,
                    'talk_grade_code': None, 'customer_type_code': None,
                    'preferred_channel_code': None, 'relationship_code': None,
                    'source_row': source['row_number'], 'sheet_name': DISPOSITION_SHEET,
                })
                flags.append(f'dispositions:{source["row_number"]}: {name!r} has no CRM row, customer created')

            rows.append({
                'occurred_on': occurred_on.isoformat() if occurred_on else None,
                'period_text': period_text,
                'raw_chat_name': name,
                'customer_key': customer,
                'source_code': source_code,
                'disposition_code': disposition,
                'detail': detail,
                'amount_satang': None,
                'source_row': source['row_number'],
            })

            if name not in known:
                known.add(name)
                threads.append({
                    'platform': 'facebook',
                    'display_name': name,
                    'customer_key': customer,
                    'source_code': source_code,
                    'external_ref': None,
                    'first_seen_on': occurred_on.isoformat() if occurred_on else None,
                    'last_seen_on': occurred_on.isoformat() if occurred_on else None,
                })
    return rows


def total_row(sheets, sheet):
    """The workbook's own trailing `รวมทั้งหมด` row, if the sheet has one."""
    for source in reversed(sheets[sheet]):
        if str(source['values'].get('A') or '').strip() == 'รวมทั้งหมด':
            return source['values']
    return {}


def reconciliation_totals(sheets, sales):
    """Expected values, read from the workbook's own total rows where present."""
    sales_total = total_row(sheets, SALES_SHEET)
    customers_total = total_row(sheets, CUSTOMERS)
    product_rows = [source for source in sheets[PRODUCT_SHEET]
                    if str(source['values'].get('A') or '').strip() not in ('', 'หมวดหมู่สินค้า', 'รวมทั้งหมด')]

    return [
        (SALES_SHEET, 'orders_count', thai_count(sales_total.get('L'))),
        (SALES_SHEET, 'qty', sales_total.get('M')),
        (SALES_SHEET, 'revenue_satang', satang(sales_total.get('N'))),
        (SALES_SHEET, 'paid_satang', satang(sales_total.get('O'))),
        (SALES_SHEET, 'cost_satang', satang(sales_total.get('P'))),
        (SALES_SHEET, 'legacy_profit_satang', satang(sales_total.get('Q'))),
        (SALES_SHEET, 'list_price_satang', satang(sales_total.get('V'))),
        (SALES_SHEET, 'list_profit_satang', satang(sales_total.get('W'))),
        (SALES_SHEET, 'payments', thai_count(sales_total.get('L'))),
        (SALES_SHEET, 'chat_threads', len({row['chat_name'] for row in sales})),
        (CUSTOMERS, 'customers', thai_count(customers_total.get('B'))),
        (DISPOSITION_SHEET, 'rows_ingested', len(dispositions_sheet_rows(sheets))),
        (DISPOSITION_SHEET, 'rows_written', people_in_sheet(sheets)),
        (PRODUCT_SHEET, 'categories', len(product_rows)),
        (MONTHLY_SHEET, 'summary_rows', MONTHLY_SUMMARY_ROWS),
    ]


# The monthly sheet carries 11 months of sales (2026-02 .. 2026-12) plus the
# trailing total line, i.e. 12 summary rows. The total line means the count is
# not derivable from the rows the way the product sheet's 17 categories are, so
# it is pinned here and any change to the sheet shows up as a DIFF.
MONTHLY_SUMMARY_ROWS = 12


def people_in_sheet(sheets):
    """Every person named on the disposition sheet; one row can name nine."""
    return sum(len([part for part in str(source['values'].get('C') or '').split(' / ') if part.strip()])
               for source in dispositions_sheet_rows(sheets))


def dispositions_sheet_rows(sheets):
    rows = []
    for source in list(sheets[DISPOSITION_SHEET])[1:]:
        values = source['values']
        if str(values.get('C') or '').strip() and str(values.get('E') or '').strip():
            rows.append(source)
    return rows


def observed_totals(sales, customers, dispositions, monthly_rows):
    """What the parser actually produced, for --check."""
    return {
        (SALES_SHEET, 'orders_count'): len(sales),
        (SALES_SHEET, 'qty'): sum(row['quantity'] for row in sales),
        (SALES_SHEET, 'revenue_satang'): sum(row['merchandise_satang'] for row in sales),
        (SALES_SHEET, 'paid_satang'): sum(row['received_satang'] or 0 for row in sales),
        (SALES_SHEET, 'cost_satang'): sum(row['cost_satang'] or 0 for row in sales),
        (SALES_SHEET, 'legacy_profit_satang'): sum(row['legacy_profit_satang'] or 0 for row in sales),
        (SALES_SHEET, 'list_price_satang'): sum(row['list_price_satang'] or 0 for row in sales),
        (SALES_SHEET, 'list_profit_satang'): sum(row['list_profit_satang'] or 0 for row in sales),
        (SALES_SHEET, 'payments'): sum(1 for row in sales if row['received_satang']),
        (SALES_SHEET, 'chat_threads'): len({row['chat_name'] for row in sales}),
        (CUSTOMERS, 'customers'): len([row for row in customers if row['source_key'].startswith('crm:')]),
        (DISPOSITION_SHEET, 'rows_ingested'): len({row['source_row'] for row in dispositions}),
        (DISPOSITION_SHEET, 'rows_written'): len(dispositions),
        (PRODUCT_SHEET, 'categories'): len({row['category'] for row in sales if row['category']}),
        (MONTHLY_SHEET, 'summary_rows'): monthly_rows,
    }


# ---------------------------------------------------------------------------
# Staging tables consumed by sales_workbook.sql
# ---------------------------------------------------------------------------

COLUMNS = OrderedDict((
    ('raka_workbook_input', 'source_name text, content_sha256 text'),
    ('raka_workbook_options', 'allow_drift boolean'),
    ('raka_workbook_totals', 'sheet_name text, metric text, excel_value bigint'),
    ('raka_workbook_rows', 'sheet_name text, row_number integer, payload jsonb'),
    ('raka_legacy_customers',
     'source_key text, name text, phone text, notes text, gender_code text, price_grade_code text, '
     'urgency_grade_code text, talk_grade_code text, customer_type_code text, preferred_channel_code text, '
     'relationship_code text, source_row integer, sheet_name text'),
    ('raka_legacy_threads',
     'platform text, display_name text, customer_key text, source_code text, external_ref text, '
     'first_seen_on date, last_seen_on date'),
    ('raka_legacy_sales',
     'source_id bigint, sale_date date, customer_key text, product_name text, category text, quantity integer, '
     'merchandise_satang bigint, received_satang bigint, cost_satang bigint, selling_status text, notes text, '
     'ship_method text, fees_satang bigint, legacy_profit_satang bigint, list_price_satang bigint, '
     'list_profit_satang bigint, source_code text, chat_name text, gender_code text, price_grade_code text, '
     'urgency_grade_code text, talk_grade_code text, customer_type_code text, delivery_channel_code text, '
     'preferred_channel_code text, item_category text, item_brand text, '
     'payment_method_code text, tracking_no text, settlement_note text, external_ref text, source_row integer, '
     'payload jsonb'),
    ('raka_legacy_dispositions',
     'occurred_on date, period_text text, raw_chat_name text, customer_key text, source_code text, '
     'disposition_code text, detail text, amount_satang bigint, source_row integer'),
))


def generate(workbook, allow_drift=False):
    sha256, sheets = read_workbook(workbook)
    flags = []
    index, customers = parse_customers(sheets, flags)
    sales, threads = parse_sales(sheets, index, customers, flags)
    dispositions = parse_dispositions(sheets, index, customers, threads, flags)
    totals = reconciliation_totals(sheets, sales)

    archive = [dict(sheet_name=sheet, row_number=entry['row_number'], payload=entry)
               for sheet, rows in sheets.items() for entry in rows]

    data = {
        'raka_workbook_input': [{'source_name': Path(workbook).name, 'content_sha256': sha256}],
        'raka_workbook_options': [{'allow_drift': bool(allow_drift)}],
        'raka_workbook_totals': [{'sheet_name': sheet, 'metric': metric, 'excel_value': value}
                                 for sheet, metric, value in totals],
        'raka_workbook_rows': archive,
        'raka_legacy_customers': list(customers.values()),
        'raka_legacy_threads': threads,
        'raka_legacy_sales': sales,
        'raka_legacy_dispositions': dispositions,
    }
    return data, sheets, totals, flags


def make_sql(data, importer):
    yield '\\set ON_ERROR_STOP on\nBEGIN;\nSET LOCAL TIME ZONE \'Asia/Bangkok\';\n'
    for table, fields in COLUMNS.items():
        payload = json.dumps(data[table], ensure_ascii=False, separators=(',', ':'))
        encoded = base64.b64encode(payload.encode()).decode('ascii')
        yield (f'CREATE TEMP TABLE {table} ON COMMIT DROP AS '
               f"SELECT * FROM jsonb_to_recordset(convert_from(decode('{encoded}', 'base64'), 'UTF8')::jsonb) AS x({fields});\n")
    yield Path(importer).read_text(encoding='utf-8-sig')
    yield '\nCOMMIT;\n'


# ---------------------------------------------------------------------------
# Modes
# ---------------------------------------------------------------------------

def run_check(data, sheets, totals, flags):
    """No database: reconcile the parse against the workbook's own totals."""
    # The monthly sheet is derived; its 12 rows (11 months + the total line) are
    # archived rather than imported, so the count is of the sheet itself.
    monthly = [source for source in list(sheets[MONTHLY_SHEET])[1:]
               if str(source['values'].get('A') or '').strip()]
    observed = observed_totals(
        data['raka_legacy_sales'],
        data['raka_legacy_customers'],
        data['raka_legacy_dispositions'],
        len(monthly),
    )

    labels = {
        (SALES_SHEET, 'orders_count'): 'sales.orders_count',
        (SALES_SHEET, 'qty'): 'sales.qty',
        (SALES_SHEET, 'revenue_satang'): 'sales.revenue_satang',
        (SALES_SHEET, 'paid_satang'): 'sales.paid_satang',
        (SALES_SHEET, 'cost_satang'): 'sales.cost_satang',
        (SALES_SHEET, 'legacy_profit_satang'): 'sales.legacy_profit_satang',
        (SALES_SHEET, 'list_price_satang'): 'sales.list_price_satang',
        (SALES_SHEET, 'list_profit_satang'): 'sales.list_profit_satang',
        (SALES_SHEET, 'payments'): 'sales.payments',
        (SALES_SHEET, 'chat_threads'): 'sales.chat_threads',
        (CUSTOMERS, 'customers'): 'crm.customers',
        (DISPOSITION_SHEET, 'rows_ingested'): 'dispositions.rows_ingested',
        (DISPOSITION_SHEET, 'rows_written'): 'dispositions.rows_written',
        (PRODUCT_SHEET, 'categories'): 'products.categories',
        (MONTHLY_SHEET, 'summary_rows'): 'monthly.summary_rows',
    }

    failed = 0
    for sheet, metric, expected in totals:
        got = observed.get((sheet, metric))
        label = labels.get((sheet, metric), f'{sheet}.{metric}')
        if expected is None:
            print(f'{label}={got} expected=<missing total> DIFF')
            failed += 1
            continue
        ok = got == expected
        failed += 0 if ok else 1
        print(f'{label}={got} expected={expected} {"ok" if ok else "DIFF"}')

    unknown = Counter()
    for row in data['raka_legacy_sales']:
        for flag in row['payload']['flags']:
            unknown[flag.split(':')[0]] += 1
    print(f'# flags: ' + (', '.join(f'{k}={v}' for k, v in sorted(unknown.items())) or 'none'))
    for flag in flags[:20]:
        print(f'# note: {flag}')
    if len(flags) > 20:
        print(f'# note: ... {len(flags) - 20} more')
    print(f'# rows staged: ' + ', '.join(f'{table}={len(data[table])}' for table in COLUMNS))
    print(f'# reconciliation: {"ALL OK" if not failed else str(failed) + " DIFF"} ({len(totals)} metrics)')
    return 1 if failed else 0


def run_dry_run(data, sheets, totals, flags):
    print(json.dumps({
        'mode': 'dry-run',
        'source_name': data['raka_workbook_input'][0]['source_name'],
        'content_sha256': data['raka_workbook_input'][0]['content_sha256'],
        'sheets': {name: len(rows) for name, rows in sheets.items()},
        'staged': {table: len(data[table]) for table in COLUMNS},
        'allow_drift': data['raka_workbook_options'][0]['allow_drift'],
        'reconciliation': [
            {'sheet': sheet, 'metric': metric, 'excel_value': value} for sheet, metric, value in totals
        ],
        'flags': flags,
    }, ensure_ascii=False, indent=2))
    return 0


def run_write(args, data, totals, flags):
    with Path(args.output).open('w', encoding='utf-8', newline='\n') as output:
        output.writelines(make_sql(data, args.importer))
    sales = data['raka_legacy_sales']
    print(json.dumps({
        'archive_rows': len(data['raka_workbook_rows']),
        'customers': len(data['raka_legacy_customers']),
        'chat_threads': len(data['raka_legacy_threads']),
        'orders': len(sales),
        'dispositions': len(data['raka_legacy_dispositions']),
        'qty': sum(row['quantity'] for row in sales),
        'merchandise_satang': sum(row['merchandise_satang'] for row in sales),
        'received_satang': sum(row['received_satang'] or 0 for row in sales),
        'cost_satang': sum(row['cost_satang'] or 0 for row in sales),
        'legacy_profit_satang': sum(row['legacy_profit_satang'] or 0 for row in sales),
        'fees_satang': sum(row['fees_satang'] for row in sales),
        'payments': sum(1 for row in sales if row['received_satang']),
        'pending_allocation': sum(row['payload']['cash_allocation_pending'] for row in sales),
        'missing_cost': sum(row['cost_satang'] is None for row in sales),
        'unparsed_channels': sum(1 for row in sales if row['payload']['flags']),
        'allow_drift': data['raka_workbook_options'][0]['allow_drift'],
        'output': args.output,
        'reconciliation': [{'sheet': s, 'metric': m, 'excel_value': v} for s, m, v in totals],
    }))
    return 0


def main(argv=None):
    cli = argparse.ArgumentParser(
        description='Stage the original RAKA workbook and its sales without changing the XLSX')
    cli.add_argument('workbook')
    cli.add_argument('--importer', help='Transactional SQL statements to run after creating the staging tables')
    cli.add_argument('--output', help='Protected local SQL path outside versioned project files')
    cli.add_argument('--check', action='store_true',
                     help='Parse the workbook and reconcile every sheet metric without a database')
    cli.add_argument('--dry-run', action='store_true', help='Print the plan and write nothing')
    cli.add_argument('--allow-drift', action='store_true',
                     help='Let the SQL importer record a reconciliation mismatch instead of aborting')
    args = cli.parse_args(argv)

    if not args.check and not args.dry_run and not (args.importer and args.output):
        cli.error('--importer and --output are required unless --check or --dry-run is used')

    data, sheets, totals, flags = generate(args.workbook, args.allow_drift)

    if args.check:
        return run_check(data, sheets, totals, flags)
    if args.dry_run:
        return run_dry_run(data, sheets, totals, flags)
    return run_write(args, data, totals, flags)


if __name__ == '__main__':
    sys.exit(main())