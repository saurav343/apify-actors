import { Buffer } from 'node:buffer';
import { ActorError, collections, isRow } from './contracts.ts';
import type { Row, SourceData } from './contracts.ts';
import { parseOwnedProfileHtml } from './profile-html.ts';

const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 100_000;
const MAX_DEPTH = 48;

export function assertJson(value: unknown, depth = 0): void {
  if (depth > MAX_DEPTH) throw new ActorError('DATA_LIMIT', 'JSON exceeds the maximum nesting depth.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (Array.isArray(value)) {
    for (const entry of value) assertJson(entry, depth + 1);
    return;
  }
  if (isRow(value)) {
    for (const entry of Object.values(value)) assertJson(entry, depth + 1);
    return;
  }
  throw new ActorError('INVALID_JSON', 'Expected plain serializable JSON values.');
}

export function enforceInputSize(input: unknown): void {
  assertJson(input);
  if (Buffer.byteLength(JSON.stringify(input)) > MAX_INPUT_BYTES) {
    throw new ActorError('DATA_LIMIT', 'Input exceeds the 8 MiB processing limit.');
  }
}

export interface LoadedSource {
  kind: 'authorized_json' | 'authorized_profile_html';
  data: SourceData;
}

export function loadSource(input: Row, allowProfileHtml: boolean): LoadedSource {
  const raw = input['sourceData'];
  const html = input['sourceHtml'];
  if (allowProfileHtml && typeof html === 'string') {
    if (!html.trim()) throw new ActorError('UNSUPPORTED_PROFILE_HTML', 'Authorized profile HTML is empty.');
    if (raw !== undefined) {
      throw new ActorError('AMBIGUOUS_SOURCE', 'Provide one authorized input source.');
    }
    return { kind: 'authorized_profile_html', data: { profiles: [parseOwnedProfileHtml(html)] } };
  }
  if (raw === undefined) {
    throw new ActorError('LIVE_SOURCE_BLOCKED', 'Provide authorized sourceData. Live LinkedIn lookup is unavailable.');
  }
  if (!isRow(raw)) throw new ActorError('INVALID_SOURCE', 'sourceData must be a JSON object.');
  const data: SourceData = {};
  let count = 0;
  for (const collection of collections) {
    if (!Object.hasOwn(raw, collection)) continue;
    const entries = raw[collection];
    if (!Array.isArray(entries) || !entries.every(isRow)) {
      throw new ActorError('INVALID_SOURCE', `${collection} must be an array of JSON objects.`);
    }
    count += entries.length;
    if (count > MAX_ROWS) throw new ActorError('DATA_LIMIT', 'Source exceeds the record limit.');
    data[collection] = entries;
  }
  return { kind: 'authorized_json', data };
}
