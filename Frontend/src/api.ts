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

interface ResolvedShortLink {
  submitted: string;
  resolvedUrl: string;
  postId: string;
}

interface ApiResult {
  actor: string;
  source: string;
  rowCount: number;
  durationMs: number;
  rows: RecordValue[];
  missingIds?: string[];
  resolvedShortLinks?: ResolvedShortLink[];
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
      for (const link of result.resolvedShortLinks ?? []) {
        logs.push(`${prefix} resolved short URL · ${link.submitted} -> ${link.resolvedUrl} (post ID ${link.postId}; URL resolution only)`);
      }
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

export interface BrowserPairingStatus {
  paired: boolean;
  connected: boolean;
  sessionId?: string;
  extensionId?: string;
  browser?: string;
  extensionVersion?: string;
  lastHeartbeatAt?: string;
  hasPendingPairingCode?: boolean;
  currentJob?: {
    id: string;
    actorId: string;
    state: string;
    statusMessage: string;
    progress?: { percent: number; message: string };
    requiredOrigin?: string;
    tabId?: number;
  } | null;
}

export interface BrowserJobApi {
  id: string;
  actorId: string;
  executionMode: 'synthetic_contract_smoke' | 'controlled_local_page';
  maxConcurrency?: number;
  targetUrl?: string;
  targetUrls?: string[];
  targets?: { index: number; targetUrl: string; state: string; workerTabId?: number; durationMs?: number; error?: string }[];
  poolStats?: { maxConcurrency: number; workerTabsCreated: number; workerTabsReused: number; activeTabsClosed: number };
  requiredOrigin?: string;
  state: 'QUEUED' | 'DISPATCHED' | 'AWAITING_SITE_PERMISSION' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  statusMessage: string;
  progress?: {
    phase: string;
    completed: number;
    total: number;
    percent: number;
    message: string;
  };
  durationMs?: number;
  tabId?: number;
  contractVersion: string;
  lastAckedSeq?: number;
  rowCount?: number;
  batchOutcome?: 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
  displayOnly?: boolean;
  usageRights?: {
    permittedSource: boolean;
    display: boolean;
    retain: boolean;
    export: boolean;
    policyId: string;
    reason: string;
    resolvedBy: string;
  };
  provenance?: {
    sourceLabel: string;
    sourceUrl?: string;
    synthetic?: boolean;
  };
  rows?: RecordValue[];
  error?: { code: string; message: string; stage: string };
}

export interface BrowserRecipeSummary {
  id: string;
  name: string;
  version: number;
  hostPattern: string;
  actorIds: string[];
  mode: 'single' | 'list';
}

const BROWSER_SERVICE_STORAGE_KEY = 'actor-studio:browser-service-url';
let cachedStudioToken: { base: string; token: string } | undefined;

export function getBrowserServiceUrl(): string {
  try {
    const saved = window.localStorage.getItem(BROWSER_SERVICE_STORAGE_KEY);
    if (saved && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/u.test(saved.trim())) {
      return saved.trim();
    }
  } catch {
    // ignore storage errors
  }
  return 'http://127.0.0.1:8788';
}

export function setBrowserServiceUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/u, '');
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/u.test(trimmed)) {
    throw new Error('Browser service URL must use http://127.0.0.1:<port> or http://localhost:<port>.');
  }
  window.localStorage.setItem(BROWSER_SERVICE_STORAGE_KEY, trimmed);
  cachedStudioToken = undefined;
  return trimmed;
}

async function ensureStudioToken(base: string, forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedStudioToken && cachedStudioToken.base === base) {
    return cachedStudioToken.token;
  }
  const response = await fetch(`${base}/api/studio/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!response.ok) {
    throw new Error(`Could not authenticate Studio session with Browser Service (${response.status}).`);
  }
  const data = await response.json() as { studioToken: string };
  cachedStudioToken = { base, token: data.studioToken };
  return data.studioToken;
}

async function browserApi<T>(
  path: string,
  options?: { method?: string; body?: unknown; requireStudioAuth?: boolean },
): Promise<T> {
  const base = getBrowserServiceUrl();
  const attempt = async (forceAuth: boolean): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (options?.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options?.requireStudioAuth) {
      headers['X-Studio-Token'] = await ensureStudioToken(base, forceAuth);
    }
    return fetch(`${base}${path}`, {
      method: options?.method ?? 'GET',
      headers,
      ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  };

  let response = await attempt(false);
  if (response.status === 401 && options?.requireStudioAuth) {
    response = await attempt(true);
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => undefined) as { error?: { code?: string; message?: string } } | undefined;
    const msg = failure?.error?.message ?? `Browser service request failed (${response.status}).`;
    const code = failure?.error?.code;
    throw new Error(code ? `${code} · ${msg}` : msg);
  }
  return await response.json() as T;
}

export async function fetchBrowserPairingStatus(): Promise<BrowserPairingStatus> {
  return browserApi<BrowserPairingStatus>('/api/pairing');
}

export async function createBrowserPairingCode(): Promise<{ code: string; expiresAt: string }> {
  return browserApi<{ code: string; expiresAt: string }>('/api/pairing/code', {
    method: 'POST',
    body: {},
    requireStudioAuth: true,
  });
}

export async function revokeBrowserPairing(): Promise<{ revoked: boolean; failedJobs?: number }> {
  return browserApi<{ revoked: boolean; failedJobs?: number }>('/api/pairing', {
    method: 'DELETE',
    requireStudioAuth: true,
  });
}

export async function pauseBrowserJob(jobId: string): Promise<{ job: BrowserJobApi }> {
  return browserApi<{ job: BrowserJobApi }>(`/api/browser/runs/${encodeURIComponent(jobId)}/pause`, {
    method: 'POST',
    body: {},
    requireStudioAuth: true,
  });
}

export async function resumeBrowserJob(jobId: string): Promise<{ job: BrowserJobApi }> {
  return browserApi<{ job: BrowserJobApi }>(`/api/browser/runs/${encodeURIComponent(jobId)}/resume`, {
    method: 'POST',
    body: {},
    requireStudioAuth: true,
  });
}

export async function cancelBrowserJob(jobId: string): Promise<{ job: BrowserJobApi }> {
  return browserApi<{ job: BrowserJobApi }>(`/api/browser/runs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
    body: {},
    requireStudioAuth: true,
  });
}

export async function fetchBrowserRecipes(): Promise<{ recipes: BrowserRecipeSummary[] }> {
  return browserApi<{ recipes: BrowserRecipeSummary[] }>('/api/browser/recipes');
}

export async function saveBrowserRecipe(recipe: {
  name: string;
  hostPattern: string;
  actorIds: string[];
  mode: 'single' | 'list';
  fields: { fieldPath: string; selector: string; attribute?: string }[];
}): Promise<{ recipe: BrowserRecipeSummary }> {
  return browserApi<{ recipe: BrowserRecipeSummary }>('/api/browser/recipes', {
    method: 'POST',
    body: recipe,
    requireStudioAuth: true,
  });
}

export async function requestVisualPick(targetUrl?: string): Promise<{ visualPick: { id: string; state: string; result?: { selector: string; textSample: string; attributeSuggested: string } | null } }> {
  return browserApi('/api/browser/visual-pick', {
    method: 'POST',
    body: targetUrl ? { targetUrl } : {},
    requireStudioAuth: true,
  });
}

export async function pollVisualPick(pickId: string): Promise<{ visualPick: { id: string; state: string; error?: string; result?: { selector: string; textSample: string; attributeSuggested: string } | null } }> {
  return browserApi(`/api/browser/visual-pick/${encodeURIComponent(pickId)}`);
}

export async function executeBrowserRun(
  actor: ActorSummary,
  input: RecordValue,
  options: {
    executionMode: 'synthetic_contract_smoke' | 'controlled_local_page';
    maxConcurrency?: number;
    targetUrl?: string;
    requiredOrigin?: string;
    onProgress?: (job: BrowserJobApi) => void;
    timeoutMs?: number;
  },
): Promise<Run> {
  const start = new Date();
  const timer = performance.now();
  const logs: string[] = [];
  const created = await browserApi<{ job: BrowserJobApi }>('/api/browser/runs', {
    method: 'POST',
    requireStudioAuth: true,
    body: {
      actorId: actor.id,
      input,
      executionMode: options.executionMode,
      ...(options.maxConcurrency !== undefined ? { maxConcurrency: options.maxConcurrency } : {}),
      ...(options.targetUrl ? { targetUrl: options.targetUrl } : {}),
      ...(options.requiredOrigin ? { requiredOrigin: options.requiredOrigin } : {}),
    },
  });

  let current = created.job;
  logs.push(`Browser job ${current.id} queued on Mode B.`);
  options.onProgress?.(current);

  const deadline = Date.now() + (options.timeoutMs ?? 120_000);
  let lastLoggedState = `${current.state}:${current.statusMessage}`;

  while (
    current.state === 'QUEUED' ||
    current.state === 'DISPATCHED' ||
    current.state === 'AWAITING_SITE_PERMISSION' ||
    current.state === 'RUNNING' ||
    current.state === 'PAUSED'
  ) {
    if (Date.now() > deadline) {
      throw new Error(`Browser job ${current.id} timed out (${current.state}).`);
    }
    await new Promise(resolve => setTimeout(resolve, 250));
    const poll = await browserApi<{ job: BrowserJobApi }>(`/api/browser/runs/${encodeURIComponent(current.id)}`);
    current = poll.job;
    const key = `${current.state}:${current.statusMessage}`;
    if (key !== lastLoggedState) {
      lastLoggedState = key;
      logs.push(`[${current.state}] ${current.statusMessage}`);
    }
    options.onProgress?.(current);
  }

  if (current.state !== 'COMPLETED' && !current.rows?.length) {
    const errMsg = current.error?.message ?? current.statusMessage;
    throw new Error(current.error?.code ? `${current.error.code} · ${errMsg}` : errMsg);
  }

  const rows = current.rows ?? [];
  const externalPolicy = current.usageRights?.policyId?.startsWith('permitted_external_public_');
  let externalHost: string | undefined;
  if (current.provenance?.sourceUrl) {
    try { externalHost = new URL(current.provenance.sourceUrl).hostname.toLowerCase(); } catch { externalHost = undefined; }
  }
  const rawLabel = current.provenance?.sourceLabel;
  const sourceLabel = current.provenance?.synthetic
    ? 'Browser Extension (Diagnostic Synthetic Smoke)'
    : externalPolicy
      ? (rawLabel && !/Controlled Sandbox/iu.test(rawLabel)
        ? rawLabel
        : externalHost === 'www.wikidata.org'
          ? 'Wikidata Public Entity (www.wikidata.org · CC0)'
          : `Permitted Public Website (${externalHost ?? 'public'})`)
      : (rawLabel ?? (current.usageRights?.policyId === 'local_controlled_test'
        ? 'Browser Extension Controlled Sandbox'
        : `Browser Extension (${current.usageRights?.policyId ?? 'Authorized Source'})`));

  const batchSummary = actor.id === '05-profile-batch' ? rows[0] : undefined;
  const batchProcessed = batchSummary && typeof batchSummary['totalProcessed'] === 'number'
    ? batchSummary['totalProcessed']
    : undefined;
  const batchFailed = batchSummary && typeof batchSummary['totalFailed'] === 'number'
    ? batchSummary['totalFailed']
    : undefined;
  const fullSectionFailed = actor.id === '06-profile-full-sections'
    ? rows.filter(row => Object.hasOwn(row, 'error')).length
    : 0;

  let effectiveCount = current.rowCount ?? rows.length;
  let status: RunSummary['status'] = current.state === 'FAILED' ? 'Failed' : 'Succeeded';

  if (batchProcessed !== undefined && batchFailed !== undefined) {
    effectiveCount = batchProcessed;
    status = batchProcessed === 0 && batchFailed > 0
      ? 'Failed'
      : batchProcessed > 0 && batchFailed > 0
        ? 'Partial'
        : 'Succeeded';
    if (batchFailed > 0) {
      logs.push(`Batch outcome: ${batchProcessed} processed, ${batchFailed} failed.`);
    }
  } else if (actor.id === '06-profile-full-sections' && fullSectionFailed > 0) {
    const processed = Math.max(0, rows.length - fullSectionFailed);
    effectiveCount = processed;
    status = processed === 0 ? 'Failed' : 'Partial';
    logs.push(`Profile sections outcome: ${processed} processed, ${fullSectionFailed} failed.`);
  }

  return {
    id: current.id,
    date: start.toISOString(),
    actor: actor.id,
    title: actor.title,
    count: effectiveCount,
    durationMs: current.durationMs ?? Math.round(performance.now() - timer),
    status,
    rows,
    logs,
    sourceLabel,
    ...(current.displayOnly ? { displayOnly: true } : {}),
  };
}
