import type { RecordValue, Schema } from './input.ts';
import { batchLabels, mergeProfileBatch, profileBatchActor } from './profile-batch.ts';

export interface ActorSummary {
  id: string;
  title: string;
  description: string;
  sourceModes: string[];
  unconfiguredSources?: string[];
  liveAcquisition: string;
}

export interface ActorDetails extends ActorSummary { inputSchema: Schema; outputSchema: Schema }

interface ApiResult {
  actor: string;
  source: string;
  rowCount: number;
  durationMs: number;
  rows: RecordValue[];
  missingIds?: string[];
  displayOnly?: true;
}

export interface RunSummary {
  id: string;
  actor: string;
  title: string;
  date: string;
  durationMs: number;
  count: number;
  status: 'Succeeded' | 'Failed' | 'Partial';
}

export interface Run extends RunSummary { rows: RecordValue[]; logs: string[]; sourceLabel?: string; displayOnly?: true }

function itemIssues(result: ApiResult): { processed: number; failed: number } | undefined {
  if (result.actor === '05-profile-batch') {
    const row = result.rows[0];
    const failed = row?.['totalFailed'];
    const processed = row?.['totalProcessed'];
    if (typeof failed === 'number' && failed > 0 && typeof processed === 'number') return { processed, failed };
  }
  if (result.actor === '06-profile-full-sections') {
    const failed = result.rows.filter(row => Object.hasOwn(row, 'error')).length;
    if (failed) return { processed: result.rowCount - failed, failed };
  }
  return undefined;
}

export async function api<T>(path: string, body?: RecordValue): Promise<T> {
  const response = await fetch(path, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : undefined);
  if (!response.ok) {
    const failure = await response.json().catch(() => undefined) as {
      error?: { code: string; reason?: string; message: string; unconfiguredSources?: string[] };
    } | undefined;
    const error = failure?.error;
    const reason = error?.unconfiguredSources?.length ? undefined : error?.reason;
    throw new Error(error ? [error.code, reason, error.message].filter(Boolean).join(' · ') : `Local API request failed (${response.status}).`);
  }
  return await response.json() as T;
}

export async function executeRuns(actor: ActorSummary, requests: readonly RecordValue[], selectorOrder?: readonly string[]): Promise<Run> {
  const start = new Date();
  const timer = performance.now();
  const rows: RecordValue[] = [];
  const logs: string[] = [];
  let succeeded = 0;
  let hasItemFailures = false;
  let sourceLabel: string | undefined;
  let displayOnly = false;
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const [index, request] of requests.entries()) {
    const prefix = `Run ${index + 1} of ${requests.length}`;
    try {
      const result = await api<ApiResult>(`/api/actors/${encodeURIComponent(actor.id)}/run`, request);
      if (result.source === 'nyc_open_data') sourceLabel = 'NYC Open Data';
      if (result.source === 'linkedin_community_management') sourceLabel = 'LinkedIn Community Management';
      if (result.source === 'independent_publisher_feed') sourceLabel = 'Independent publisher feed';
      if (result.source === 'owner_portfolio_profile') sourceLabel = 'Owner-published profiles';
      if (result.source === 'wikidata_company') sourceLabel = 'Wikidata company enrichment';
      if (result.source === 'mixed_company_sources') sourceLabel = 'Publisher feed and Wikidata';
      if (result.displayOnly) displayOnly = true;
      bytes += encoder.encode(JSON.stringify(result.rows)).byteLength;
      if (bytes > 32 * 1024 * 1024) {
        logs.push(`${prefix} stopped · The combined result exceeds 32 MiB. Run the remaining inputs separately.`);
        break;
      }
      for (const row of result.rows) rows.push(row);
      if (result.missingIds?.length) {
        hasItemFailures = true;
        if (result.rowCount) succeeded++;
        const missingLabel = result.source === 'nyc_open_data' ? 'NYC Job IDs'
          : result.source === 'wikidata_company' || result.source === 'mixed_company_sources' ? 'company identifiers' : 'publisher identifiers';
        logs.push(`${prefix} · ${result.rowCount} returned, ${result.missingIds.length} unresolved ${missingLabel} (${result.missingIds.join(', ')})`);
        continue;
      }
      const issues = itemIssues(result);
      if (issues) {
        hasItemFailures = true;
        if (issues.processed) succeeded++;
        logs.push(`${prefix} · ${issues.processed} processed, ${issues.failed} failed in ${result.durationMs} ms · ${result.source}`);
      } else {
        succeeded++;
        logs.push(`${prefix} succeeded · ${result.rowCount} records in ${result.durationMs} ms · ${result.source}`);
      }
    } catch (error) {
      logs.push(`${prefix} failed · ${error instanceof Error ? error.message : 'Execution failed.'}`);
    }
  }
  let status: RunSummary['status'] = succeeded === requests.length && !hasItemFailures ? 'Succeeded' : succeeded ? 'Partial' : 'Failed';
  if (actor.id === profileBatchActor && rows.length > 0 && (selectorOrder !== undefined || requests.length > 1)) {
    const combined = mergeProfileBatch(rows, selectorOrder ?? requests.flatMap(batchLabels));
    rows.splice(0, rows.length, combined);
    if (combined['totalUnresolved']) {
      status = Number(combined['totalProcessed']) > 0 ? 'Partial' : 'Failed';
      logs.push(`${combined['totalUnresolved']} selectors were unresolved. See the per-request results.`);
    }
  }
  return {
    id: `${start.getTime()}-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`, date: start.toISOString(),
    actor: actor.id, title: actor.title, count: rows.length, durationMs: Math.round(performance.now() - timer),
    status, rows, logs, ...(sourceLabel ? { sourceLabel } : {}), ...(displayOnly ? { displayOnly: true } : {}),
  };
}
