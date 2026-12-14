import { strToU8, zipSync } from 'fflate';
import { isRecord } from './input.ts';
import type { RecordValue } from './input.ts';

export type Format = 'json' | 'jsonl' | 'csv' | 'tsv' | 'xml' | 'xlsx';
export interface Column { path: string[]; label: string }

export function displayValue(value: unknown): string {
  return typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value);
}

export function fieldsOf(rows: readonly RecordValue[], flatten = false): Column[] {
  const fields = new Map<string, Column>();
  function collect(path: string[], value: unknown): void {
    if (flatten && isRecord(value) && Object.keys(value).length && path.length < 12) {
      for (const [key, item] of Object.entries(value)) collect([...path, key], item);
    } else fields.set(JSON.stringify(path), { path, label: path.join('.') });
  }
  for (const row of rows) for (const [key, value] of Object.entries(row)) collect([key], value);
  return [...fields.values()];
}

export function fieldValue(data: RecordValue, path: readonly string[]): unknown {
  let current: unknown = data;
  for (const key of path) current = isRecord(current) && Object.hasOwn(current, key) ? current[key] : undefined;
  return current;
}

export function projectRows(rows: readonly RecordValue[], columns: readonly Column[]): RecordValue[] {
  const names = columns.map(column => column.label.trim());
  if (names.some(name => !name) || new Set(names).size !== names.length) throw new Error('Give each selected field a unique, nonempty name.');
  return rows.map(row => Object.fromEntries(columns.flatMap(({ path }, index) => {
    const value = fieldValue(row, path);
    return value === undefined ? [] : [[names[index]!, value]];
  })));
}

export function filterRows(rows: readonly RecordValue[], query: string): RecordValue[] {
  const needle = query.trim().toLowerCase();
  return needle ? rows.filter(row => Object.values(row).some(value => displayValue(value).toLowerCase().includes(needle))) : [...rows];
}

function escaped(cell: unknown, separator: string): string {
  let value = cell == null ? '' : displayValue(cell);
  if (typeof cell === 'string' && /^[\s\u0000-\u001f\uFEFF]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value)) value = `'${value}`;
  return value.includes(separator) || /["\r\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function delimited(rows: readonly RecordValue[], separator: string, columns?: string[]): string {
  const fields = columns ?? fieldsOf(rows).map(field => field.path[0]!);
  if (!fields.length) return '';
  return [fields.map(field => escaped(field, separator)).join(separator),
    ...rows.map(row => fields.map(key => escaped(Object.hasOwn(row, key) ? row[key] : undefined, separator)).join(separator))].join('\r\n') + '\r\n';
}

function xml(value: string): string {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8"?>';
const workbookNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const packageNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
const relationNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function columnAddress(index: number): string {
  let address = '';
  for (let number = index + 1; number; number = Math.floor((number - 1) / 26)) {
    address = String.fromCharCode(65 + (number - 1) % 26) + address;
  }
  return address;
}

function worksheet(rows: readonly RecordValue[], columns?: string[]): string {
  const keys = columns ?? fieldsOf(rows).map(field => field.path[0]!);
  if (keys.length > 16_384 || rows.length >= 1_048_576) throw new Error('The selected data exceeds Excel worksheet limits.');
  const data = [keys, ...rows.map(row => keys.map(key => Object.hasOwn(row, key) ? row[key] : undefined))];
  const sheet = data.map((row, index) => `<row r="${index + 1}">${row.map((value, column) => {
    const address = `${columnAddress(column)}${index + 1}`;
    if (value === undefined || value === null) return '';
    if (typeof value === 'number') return `<c r="${address}"><v>${value}</v></c>`;
    if (typeof value === 'boolean') return `<c r="${address}" t="b"><v>${Number(value)}</v></c>`;
    const text = displayValue(value);
    if (text.length > 32_767) throw new Error('An Excel cell exceeds 32,767 characters. Expand the nested section into its own sheet or use JSON.');
    return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `${xmlDeclaration}<worksheet xmlns="${workbookNs}"><sheetData>${sheet}</sheetData></worksheet>`;
}

function availableLabel(keys: readonly string[], label: string): string {
  const used = new Set(keys);
  while (used.has(label)) label += ' (Studio)';
  return label;
}

function nestedRows(rows: readonly RecordValue[], key: string): RecordValue[] {
  const entries = rows.flatMap((row, index) => {
    const value = Object.hasOwn(row, key) ? row[key] : undefined;
    if (Array.isArray(value)) return value.map(item => ({ item: isRecord(item) ? item : { Value: item }, entry: '', parent: index + 1 }));
    if (!isRecord(value)) return [];
    const properties = Object.entries(value);
    if (properties.length && properties.every(([, item]) => isRecord(item))) {
      return properties.map(([entry, item]) => ({ item: item as RecordValue, entry, parent: index + 1 }));
    }
    return [{ item: value, entry: '', parent: index + 1 }];
  });
  const keys = fieldsOf(entries.map(({ item }) => item)).map(field => field.path[0]!);
  const parentLabel = availableLabel(keys, 'Parent row');
  const entryLabel = availableLabel(keys, 'Entry key');
  return entries.map(({ item, entry, parent }) => ({ [parentLabel]: parent, ...(entry ? { [entryLabel]: entry } : {}), ...item }));
}

function workbook(rows: readonly RecordValue[], sections: readonly string[], columns?: string[]): Uint8Array<ArrayBuffer> {
  const keys = columns ?? fieldsOf(rows).map(field => field.path[0]!);
  const rowLabel = availableLabel(keys, 'Row');
  const sheets = [{ name: 'Results', rows: rows.map((row, index) => ({
    ...(sections.length ? { [rowLabel]: index + 1 } : {}), ...Object.fromEntries(Object.entries(row).filter(([key]) => !sections.includes(key))),
  })) }];
  for (const section of new Set(sections)) {
    const name = section.replace(/[\\/?*\[\]:\x00-\x1F]/gu, ' ').replace(/^'+|'+$/gu, '').trim().slice(0, 26);
    sheets.push({ name: `${sheets.length} ${name}`.trim(), rows: nestedRows(rows, section) });
  }
  const parts: Record<string, Uint8Array> = {};
  const add = (path: string, contents: string) => { parts[path] = strToU8(xmlDeclaration + contents); };
  add('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  add('_rels/.rels', `<Relationships xmlns="${packageNs}"><Relationship Id="rId1" Type="${relationNs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add('xl/workbook.xml', `<workbook xmlns="${workbookNs}" xmlns:r="${relationNs}"><sheets>${sheets.map((sheet, index) => `<sheet name="${xml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`);
  add('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${packageNs}">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${relationNs}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}</Relationships>`);
  for (const [index, sheet] of sheets.entries()) {
    const headers = index === 0 ? [...(sections.length ? [rowLabel] : []), ...keys.filter(key => !sections.includes(key))] : undefined;
    parts[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheet(sheet.rows, headers));
  }
  return zipSync(parts);
}

const mediaTypes: Record<Format, string> = {
  json: 'application/json', jsonl: 'application/x-ndjson', csv: 'text/csv', tsv: 'text/tab-separated-values',
  xml: 'application/xml', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function exportData(rows: readonly RecordValue[], format: Format, sections: readonly string[] = [], columns?: string[]) {
  let body: string | Uint8Array<ArrayBuffer>;
  switch (format) {
    case 'json': body = JSON.stringify(rows, null, 2); break;
    case 'jsonl': body = rows.map(row => JSON.stringify(row) + '\n').join(''); break;
    case 'csv': body = delimited(rows, ',', columns); break;
    case 'tsv': body = delimited(rows, '\t', columns); break;
    case 'xml': body = `${xmlDeclaration}\n<results>${rows.map(row => '<row>' + Object.entries(row).map(([field, value]) =>
      `<field name="${xml(field)}" type="${value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value}">${xml(displayValue(value))}</field>`).join('') + '</row>').join('')}</results>\n`; break;
    case 'xlsx': body = workbook(rows, sections, columns); break;
  }
  return { body, mediaType: mediaTypes[format] };
}
