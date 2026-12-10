import hashlib
import io
import json
import posixpath
import re
import xml.etree.ElementTree as ET
import zipfile
from decimal import Decimal
from pathlib import Path


MAIN = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'


def read_workbook(path):
    source = Path(path).read_bytes()
    with zipfile.ZipFile(io.BytesIO(source)) as book:
        def xml(name):
            return ET.fromstring(book.read(name))

        strings = []
        if 'xl/sharedStrings.xml' in book.namelist():
            strings = [text_content(entry) for entry in xml('xl/sharedStrings.xml')]
        targets = {entry.get('Id'): entry.get('Target') for entry in xml('xl/_rels/workbook.xml.rels')}
        sheets = {}
        for sheet in xml('xl/workbook.xml').find(MAIN + 'sheets'):
            target = targets[sheet.get(REL + 'id')]
            part = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/' + target)
            rows = []
            for row in xml(part).find(MAIN + 'sheetData'):
                values, formulas, errors = {}, {}, {}
                for cell in row:
                    coordinate = cell.get('r')
                    column = re.match(r'[A-Z]+', coordinate).group(0)
                    formula = cell.find(MAIN + 'f')
                    cell_type = cell.get('t')
                    raw = cell.findtext(MAIN + 'v')
                    if formula is not None:
                        formulas[column] = {'text': formula.text or '', **formula.attrib}
                    if cell_type == 'inlineStr':
                        values[column] = text_content(cell.find(MAIN + 'is'))
                    elif raw is not None:
                        if cell_type == 's':
                            values[column] = strings[int(raw)]
                        elif cell_type == 'b':
                            values[column] = raw == '1'
                        elif cell_type == 'e':
                            errors[column] = raw
                        elif cell_type in ('str', 'd'):
                            values[column] = raw
                        else:
                            amount = Decimal(raw)
                            values[column] = int(amount) if amount == amount.to_integral_value() else float(amount)
                if values or formulas or errors:
                    rows.append({'row_number': int(row.get('r')), 'values': values, 'formulas': formulas, 'errors': errors})
            sheets[sheet.get('name')] = rows
    return hashlib.sha256(source).hexdigest(), sheets


def text_content(node):
    return ''.join(text.text or '' for text in node.iter(MAIN + 't')) if node is not None else ''


def sales_rows(sheets):
    return [row for row in sheets['สรุปยอดปิดการขาย'] if type(row['values'].get('A')) is int]


if __name__ == '__main__':
    import argparse
    from collections import Counter

    cli = argparse.ArgumentParser(description='Inspect workbook structure without printing customer records')
    cli.add_argument('workbook')
    args = cli.parse_args()
    digest, sheets = read_workbook(args.workbook)
    rows = [row['values'] for row in sales_rows(sheets)]
    print(json.dumps({
        'sha256': digest,
        'sheets': {name: len(entries) for name, entries in sheets.items()},
        'sales': len(rows),
        'statuses': Counter(row.get('S') for row in rows),
        'missing_customer': sum(not row.get('D') for row in rows),
        'missing_price': sum(row.get('N') is None for row in rows),
        'missing_paid': sum(row.get('O') is None for row in rows),
        'missing_cost': sum(row.get('P') is None for row in rows),
        'negative_received_difference': sum(row.get('O') is not None and row.get('N') is not None and row['O'] < row['N'] for row in rows),
        'non_positive_merchandise': sum(row.get('N') is not None and row['N'] <= 0 for row in rows),
        'quantities': Counter(row.get('M') for row in rows),
        'total_received': str(sum((Decimal(str(row['O'])) for row in rows if row.get('O') is not None), Decimal(0))),
    }, ensure_ascii=False, indent=2))
