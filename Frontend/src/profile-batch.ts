import { profileKey, profileLabel, profileLookupKeys } from '@linkedin-actors/core/profile-identifier';
import { isRecord, maxInputBytes } from './input.ts';
import type { RecordValue } from './input.ts';

export const profileBatchActor = '05-profile-batch';
export const maxProfileBatchInputBytes = 32 * 1024 * 1024;
const targetChunkBytes = 7 * 1024 * 1024;
const encoder = new TextEncoder();

export interface RequestPlan { requests: RecordValue[]; selectorOrder?: string[] }

function jsonBytes(value: unknown): number { return encoder.encode(JSON.stringify(value)).byteLength; }

export function batchLabels(request: RecordValue): string[] {
  const values = request['usernames'];
  if (!Array.isArray(values)) return [];
  const keys = values.map(profileKey).filter((key): key is string => key !== undefined);
  return [...new Set(keys)].map(profileLabel);
}

export function splitProfileBatch(input: RecordValue): RequestPlan {
  if (jsonBytes(input) <= maxInputBytes) return { requests: [input] };
  const source = input['sourceData'];
  if (!isRecord(source) || Object.keys(source).some(key => key !== 'profiles')) {
    throw new Error('Provide the authorized profiles collection to split this batch.');
  }
  const supplied = source['profiles'];
  if (!Array.isArray(supplied) || supplied.length > 100_000 || !supplied.every(isRecord)) {
    throw new Error('The profiles collection must contain at most 100,000 JSON objects.');
  }
  const rows: RecordValue[] = supplied;
  const selectors = new Map<string, { value: string; index: number }>();
  for (const [index, value] of (input['usernames'] as string[]).entries()) {
    const key = profileKey(value);
    if (key === undefined || value.length > 512) throw new Error(`Invalid profile identifier at position ${index + 1}.`);
    if (!selectors.has(key)) selectors.set(key, { value, index });
  }

  const keysByRow = rows.map(profileLookupKeys);
  const rowsByKey = new Map<string, number[]>();
  for (const [index, keys] of keysByRow.entries()) {
    for (const key of keys) {
      const indices = rowsByKey.get(key) ?? [];
      if (!rowsByKey.has(key)) rowsByKey.set(key, indices);
      indices.push(index);
    }
  }
  const visited = new Set<string>();
  const envelope = { ...input, usernames: [], sourceData: { profiles: [] } };
  const overhead = jsonBytes(envelope);
  const requests: RecordValue[] = [];
  let chunkSelectors: { value: string; index: number }[] = [];
  let chunkRows: number[] = [];
  let usedBytes = overhead;

  function flush(): void {
    requests.push({ ...envelope, usernames: chunkSelectors.sort((a, b) => a.index - b.index).map(item => item.value),
      sourceData: { profiles: chunkRows.sort((a, b) => a - b).map(index => rows[index]!) } });
    chunkSelectors = [];
    chunkRows = [];
    usedBytes = overhead;
  }

  for (const first of selectors.keys()) {
    if (visited.has(first)) continue;
    // Keep connected aliases and source rows together so conflicts remain visible to the Actor.
    const groupRows = new Set<number>();
    const groupSelectors: { value: string; index: number }[] = [];
    const pending = [first];
    visited.add(first);
    for (const key of pending) {
      const selector = selectors.get(key);
      if (selector) groupSelectors.push(selector);
      for (const index of rowsByKey.get(key) ?? []) {
        if (groupRows.has(index)) continue;
        groupRows.add(index);
        for (const alias of keysByRow[index]!) {
          if (visited.has(alias)) continue;
          visited.add(alias);
          pending.push(alias);
        }
      }
    }
    const groupBytes = [...groupRows].reduce((total, index) => total + jsonBytes(rows[index]) + 1, 0) +
      groupSelectors.reduce((total, selector) => total + jsonBytes(selector.value) + 1, 0);
    // The byte count includes an extra comma for each populated array.
    if (overhead + groupBytes - 1 - Number(groupRows.size > 0) > maxInputBytes) {
      throw new Error(`A linked profile group for ${profileLabel(first)} exceeds the 8 MiB per-request limit.`);
    }
    if (chunkSelectors.length && usedBytes + groupBytes > targetChunkBytes) flush();
    for (const index of groupRows) chunkRows.push(index);
    chunkSelectors.push(...groupSelectors);
    usedBytes += groupBytes;
  }
  if (chunkSelectors.length) flush();
  return { requests, selectorOrder: [...selectors.keys()].map(profileLabel) };
}

export function mergeProfileBatch(rows: readonly RecordValue[], labels: readonly string[]): RecordValue {
  const results = new Map<string, unknown>();
  const reasons = new Map<string, unknown>();
  const duplicates = new Map<string, unknown>();
  for (const row of rows) {
    for (const [field, map] of [['results', results], ['failedReasons', reasons], ['duplicateUsernames', duplicates]] as const) {
      const values = row[field];
      if (isRecord(values)) for (const [label, value] of Object.entries(values)) map.set(label, value);
    }
    if (Array.isArray(row['failedUsernames'])) for (const label of row['failedUsernames']) {
      if (typeof label === 'string' && !reasons.has(label)) reasons.set(label, 'RECORD_NOT_FOUND');
    }
  }
  const ordered = [...new Set(labels)];
  const entries = (map: Map<string, unknown>) => Object.fromEntries(ordered.filter(label => map.has(label)).map(label => [label, map.get(label)]));
  const failedUsernames = ordered.filter(label => reasons.has(label));
  const unresolvedUsernames = ordered.filter(label => !results.has(label) && !reasons.has(label) && !duplicates.has(label));
  return {
    results: entries(results), failedUsernames, totalProcessed: results.size, totalFailed: failedUsernames.length,
    ...(reasons.size ? { failedReasons: entries(reasons) } : {}),
    ...(duplicates.size ? { duplicateUsernames: entries(duplicates) } : {}),
    ...(unresolvedUsernames.length ? { unresolvedUsernames, totalUnresolved: unresolvedUsernames.length } : {}),
  };
}
