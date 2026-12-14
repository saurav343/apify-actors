"""Independently parse the portfolio's generated Studio exports."""

import csv
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else 'test-results/p0-portfolio')
NYC_PILOT = '--nyc-pilot' in sys.argv[2:]
NS = {'x': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
FORMATS = ('json', 'jsonl', 'csv', 'tsv', 'xlsx', 'xml')


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def check_text(actual, expected, *, delimited=False):
    if isinstance(expected, (dict, list, int, float, bool)):
        assert json.loads(actual) == expected, (actual, expected)
    elif expected is None:
        assert actual == ('' if delimited else 'null'), actual
    else:
        assert actual == expected, (actual, expected)


def xlsx_rows(path):
    with ZipFile(path) as book:
        sheet = ET.fromstring(book.read('xl/worksheets/sheet1.xml'))
    assert not sheet.findall('.//x:f', NS)
    rows = []
    for row in sheet.findall('.//x:row', NS):
        cells = {}
        for cell in row.findall('x:c', NS):
            column = cell.attrib['r'].rstrip('0123456789')
            kind = cell.get('t')
            if kind == 'inlineStr':
                value = cell.findtext('x:is/x:t', default='', namespaces=NS)
            else:
                raw = cell.findtext('x:v', namespaces=NS)
                value = raw == '1' if kind == 'b' else json.loads(raw)
            cells[column] = value
        rows.append(cells)
    return rows


def validate(actor):
    folder = ROOT / actor['id']
    reference = read_json(folder / 'response.json')['rows']
    assert len(reference) == actor['rowCount'] > 0
    assert read_json(folder / 'results.json') == reference
    assert [json.loads(line) for line in (folder / 'results.jsonl').read_text(encoding='utf-8').splitlines()] == reference
    headings = list(dict.fromkeys(key for row in reference for key in row))
    for extension, separator in [('csv', ','), ('tsv', '\t')]:
        with (folder / f'results.{extension}').open(encoding='utf-8', newline='') as handle:
            parsed = csv.DictReader(handle, delimiter=separator)
            assert parsed.fieldnames == headings
            for row, expected in zip(parsed, reference, strict=True):
                for key in headings:
                    check_text(row[key], expected.get(key), delimited=True)
    root = ET.parse(folder / 'results.xml').getroot()
    assert root.tag == 'results'
    for row, expected in zip(root.findall('row'), reference, strict=True):
        fields = {field.attrib['name']: field.text or '' for field in row.findall('field')}
        assert list(fields) == list(expected)
        for key, value in fields.items():
            check_text(value, expected[key])

    header, *rows = xlsx_rows(folder / 'results.xlsx')
    assert list(header.values()) == headings
    for cells, expected in zip(rows, reference, strict=True):
        mapped = {header[column]: value for column, value in cells.items()}
        assert set(mapped) == {key for key, value in expected.items() if value is not None}
        for key, value in mapped.items():
            reference_value = expected[key]
            if isinstance(reference_value, (dict, list)):
                assert isinstance(value, str) and json.loads(value) == reference_value
            else:
                assert type(value) is type(reference_value) and value == reference_value
    return {**actor, 'status': 'REAL_EXPORT_CHECK_PASSED' if NYC_PILOT else 'SYNTHETIC_TEST_PASSED'}


portfolio = read_json(ROOT / 'index.json')
assert portfolio['fixtureType'] == ('nyc_open_data' if NYC_PILOT else 'synthetic')
ids = {actor['id'] for actor in portfolio['actors']}
if NYC_PILOT:
    assert ids == {'15-job-detail'} and len(portfolio['actors']) == 1
else:
    assert len(ids) == 20
for actor in portfolio['actors']:
    assert tuple(actor['formats']) == FORMATS
checks = [validate(actor) for actor in portfolio['actors']]
(ROOT / 'export-validation.json').write_text(json.dumps({
    'fixtureType': portfolio['fixtureType'], 'fileCount': len(checks) * len(FORMATS), 'actors': checks,
    'validated': ['Row counts and order', 'Field names and values', 'Embedded nested structures', 'Workbook cell types'],
}, indent=2) + '\n', encoding='utf-8')
print(f'Independently parsed all {len(checks) * len(FORMATS)} files across {len(checks)} Actors.')
