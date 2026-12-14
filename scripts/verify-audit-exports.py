"""Read the six Chrome downloads with standard-library parsers."""

import csv
import json
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile


downloads = Path('test-results/actor-studio')
batch = downloads / '05-profile-batch-results'
second_expected = {
    'public_identifier': 'second-fixture',
    'first_name': 'José 明',
    'current_company_urn': '7000000000000000001',
    'headline': 'Quotes "here", comma\nand newline & <tag>',
}

reference, = json.loads(batch.with_suffix('.json').read_text(encoding='utf-8'))
assert reference['Processed profiles'] == 2
assert len(reference['results']) == 2
second = reference['results']['second-fixture']['basic_info']
assert all(second[key] == value for key, value in second_expected.items())
assert [json.loads(line) for line in batch.with_suffix('.jsonl').read_text(encoding='utf-8').splitlines()] == [reference]

for extension, separator in [('csv', ','), ('tsv', '\t')]:
    with batch.with_suffix(f'.{extension}').open(encoding='utf-8', newline='') as handle:
        reader = csv.DictReader(handle, delimiter=separator)
        assert reader.fieldnames == list(reference)
        result, = reader
    assert json.loads(result['results']) == reference['results']
    assert json.loads(result['failedUsernames']) == reference['failedUsernames']
    assert int(result['Processed profiles']) == 2

document = ET.parse(batch.with_suffix('.xml'))
xml_row, = document.findall('row')
xml_fields = {field.get('name'): field.text for field in xml_row.findall('field')}
assert json.loads(xml_fields['results']) == reference['results']
assert int(xml_fields['Processed profiles']) == 2

NS = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with ZipFile(batch.with_suffix('.xlsx')) as workbook:
    sheets = ET.fromstring(workbook.read('xl/workbook.xml')).findall('s:sheets/s:sheet', NS)
    assert [sheet.get('name') for sheet in sheets] == ['Results', '1 results']
    root, nested = [ET.fromstring(workbook.read(f'xl/worksheets/sheet{i}.xml')) for i in (1, 2)]
    assert not root.findall('.//s:f', NS) and not nested.findall('.//s:f', NS)


def read_sheet(sheet):
    return [{cell.get('r').rstrip('0123456789'): (
        cell.findtext('s:is/s:t', namespaces=NS) if cell.get('t') == 'inlineStr'
        else int(cell.findtext('s:v', namespaces=NS))
    ) for cell in row.findall('s:c', NS)} for row in sheet.findall('.//s:row', NS)]


header, data = read_sheet(root)
summary = {header[column]: value for column, value in data.items()}
assert summary['Processed profiles'] == 2 and summary['Row'] == 1
header, *children = read_sheet(nested)
assert len(children) == 2
children = [{header[column]: value for column, value in row.items()} for row in children]
assert all(row['Parent row'] == summary['Row'] for row in children)
for child in children:
    assert json.loads(child['basic_info']) == reference['results'][child['Entry key']]['basic_info']

result = {
    'status': 'SYNTHETIC_TEST_PASSED',
    'datasetRows': 1,
    'nestedProfiles': 2,
    'formats': ['JSON', 'JSONL', 'CSV', 'TSV', 'XLSX', 'XML'],
    'checks': ['Parsed downloaded files', 'Count and field labels', 'Nested content',
               'UTF-8 and escaped multiline values', '19-digit identifier preserved as a string',
               'XLSX sheet structure and parent-row links'],
}
destination = Path('test-results/profile-audit')
destination.mkdir(parents=True, exist_ok=True)
(destination / 'export-validation.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
print('All six browser downloads passed record, value, Unicode, structure and identifier checks.')
