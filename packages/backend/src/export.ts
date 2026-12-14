import type { Row } from '@linkedin-actors/core';

export type Format = 'json' | 'jsonl' | 'csv';

const formulaPrefix = /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/u;

function escaped(value: unknown): string {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'string' ? value :
    typeof value === 'object' ? JSON.stringify(value) : String(value);
  const safe = typeof value === 'string' && formulaPrefix.test(text) ? `'${text}` : text;
  return /[",\r\n]/u.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function* exportRows(rows: readonly Row[], format: Exclude<Format, 'json'>): Iterable<string> {
  if (format === 'jsonl') {
    for (const row of rows) yield `${JSON.stringify(row)}\n`;
    return;
  }
  const fields = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) fields.add(key);
  }
  if (fields.size === 0) return;
  const keys = [...fields];
  yield keys.map(escaped).join(',') + '\r\n';
  for (const row of rows) {
    yield keys.map(key => escaped(Object.hasOwn(row, key) ? row[key] : undefined)).join(',') + '\r\n';
  }
}
