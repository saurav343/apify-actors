import { createServer as createHttpServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { isRow } from '@linkedin-actors/core';
import type { Row } from '@linkedin-actors/core';
import { exportRows } from '../../backend/src/export.ts';
import type { Format } from '../../backend/src/export.ts';
import { ACQUISITION_CONTRACT_VERSION } from '../../acquisition-contract/src/index.ts';
import type { FieldMappingRule, FieldProvenance, VisualPickResult } from '../../browser-extractor/src/index.ts';
import { renderControlledSandboxPage } from './controlled-sandbox.ts';
import { ExecutionManager, JobManagerError } from './execution-manager.ts';
import type { BrowserExecutionMode, TabPoolStats, TargetExecutionRecord, TargetExecutionState } from './execution-manager.ts';
import { PairingError, PairingManager, StudioSessionStore } from './pairing.ts';
import { RecipeStore } from './recipes-store.ts';

const LOOPBACK_PEERS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const DEFAULT_STUDIO_ORIGINS = ['http://127.0.0.1:8787', 'http://localhost:8787'];
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/[a-z]{32}$/u;

const TARGET_STATES = new Set<TargetExecutionState>(['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED']);

function parseTargetUpdates(raw: unknown): TargetExecutionRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: TargetExecutionRecord[] = [];
  for (const item of raw) {
    if (!isRow(item) || typeof item['index'] !== 'number' || typeof item['targetUrl'] !== 'string' || typeof item['state'] !== 'string') continue;
    const state = item['state'] as TargetExecutionState;
    if (!TARGET_STATES.has(state)) continue;
    list.push({
      index: item['index'],
      targetUrl: item['targetUrl'],
      state,
      ...(typeof item['workerTabId'] === 'number' ? { workerTabId: item['workerTabId'] } : {}),
      ...(typeof item['durationMs'] === 'number' ? { durationMs: item['durationMs'] } : {}),
      ...(typeof item['error'] === 'string' ? { error: item['error'] } : {}),
    });
  }
  return list.length ? list : undefined;
}

function parsePoolStats(raw: unknown): TabPoolStats | undefined {
  if (!isRow(raw)) return undefined;
  if (
    typeof raw['maxConcurrency'] !== 'number' ||
    typeof raw['workerTabsCreated'] !== 'number' ||
    typeof raw['workerTabsReused'] !== 'number' ||
    typeof raw['activeTabsClosed'] !== 'number'
  ) return undefined;
  return {
    maxConcurrency: raw['maxConcurrency'],
    workerTabsCreated: raw['workerTabsCreated'],
    workerTabsReused: raw['workerTabsReused'],
    activeTabsClosed: raw['activeTabsClosed'],
  };
}

export interface BrowserServiceOptions {
  port?: number;
  studioOrigins?: readonly string[];
  approvedLocalTestHosts?: readonly string[];
  pairing?: PairingManager;
  execution?: ExecutionManager;
  recipes?: RecipeStore;
  studioSessions?: StudioSessionStore;
}

class HttpRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpRequestError';
    this.status = status;
    this.code = code;
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const json = Buffer.from(JSON.stringify(body), 'utf8');
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': json.length,
    'Cache-Control': 'no-store',
  });
  response.end(json);
}

function sendHtml(response: ServerResponse, status: number, html: string): void {
  const buf = Buffer.from(html, 'utf8');
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(buf);
}

async function readJsonBody(request: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const lengthHeader = request.headers['content-length'];
  if (lengthHeader && Number(lengthHeader) > maxBytes) {
    throw new HttpRequestError(413, 'BODY_TOO_LARGE', 'Request body exceeds maximum allowed size.');
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : (chunk as Buffer);
    total += buf.length;
    if (total > maxBytes) {
      throw new HttpRequestError(413, 'BODY_TOO_LARGE', 'Request body exceeds maximum allowed size.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpRequestError(400, 'INVALID_JSON', 'Request body must contain valid JSON.');
  }
}

function parseFormat(searchParams: URLSearchParams): Format {
  const format = searchParams.get('format') ?? 'json';
  if (format === 'json' || format === 'jsonl' || format === 'csv') return format;
  throw new HttpRequestError(400, 'UNSUPPORTED_FORMAT', `Unsupported export format "${format}".`);
}

function isAllowedOrigin(origin: string | undefined, studioOrigins: ReadonlySet<string>): { allowed: boolean; isExtension: boolean } {
  if (!origin) return { allowed: true, isExtension: false };
  if (studioOrigins.has(origin)) return { allowed: true, isExtension: false };
  if (EXTENSION_ORIGIN_RE.test(origin)) return { allowed: true, isExtension: true };
  return { allowed: false, isExtension: false };
}

function isExtensionPath(pathname: string): boolean {
  return pathname.startsWith('/api/extension/');
}

function isStudioControlPath(pathname: string, method: string): boolean {
  if (pathname === '/api/pairing/code' && method === 'POST') return true;
  if (pathname === '/api/browser/runs' && method === 'POST') return true;
  if (/^\/api\/browser\/runs\/[^/]+\/(pause|resume|cancel)$/u.test(pathname) && method === 'POST') return true;
  if (/^\/api\/browser\/runs\/[^/]+\/export$/u.test(pathname) && method === 'GET') return true;
  if (pathname === '/api/browser/recipes' && method === 'POST') return true;
  if (/^\/api\/browser\/recipes\/[^/]+$/u.test(pathname) && method === 'DELETE') return true;
  if (pathname === '/api/browser/visual-pick' && method === 'POST') return true;
  return false;
}

export function createBrowserServiceServer(options: BrowserServiceOptions = {}): Server {
  const pairing = options.pairing ?? new PairingManager();
  const execution = options.execution ?? new ExecutionManager({
    ...(options.approvedLocalTestHosts ? { approvedLocalTestHosts: options.approvedLocalTestHosts } : {}),
  });
  const recipes = options.recipes ?? new RecipeStore();
  const studioSessions = options.studioSessions ?? new StudioSessionStore();
  const studioOrigins = new Set([...DEFAULT_STUDIO_ORIGINS, ...(options.studioOrigins ?? [])]);

  return createHttpServer(async (request, response) => {
    try {
      const peer = request.socket.remoteAddress ?? '';
      if (!LOOPBACK_PEERS.has(peer)) {
        throw new HttpRequestError(403, 'LOOPBACK_ONLY', 'Browser Acquisition Service only accepts local loopback connections.');
      }

      const origin = request.headers.origin;
      const originCheck = isAllowedOrigin(origin, studioOrigins);
      if (!originCheck.allowed) {
        throw new HttpRequestError(403, 'UNAUTHORIZED_ORIGIN', `Origin "${origin}" is not authorized to access Browser Acquisition Service.`);
      }
      if (origin) {
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Vary', 'Origin');
        response.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Studio-Token');
      }

      if (request.method === 'OPTIONS') {
        response.writeHead(204);
        response.end();
        return;
      }

      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const pathname = url.pathname;
      const method = request.method ?? 'GET';
      const serviceHostHeader = request.headers.host || '127.0.0.1:8788';
      const serviceBaseUrl = `http://${serviceHostHeader}`;

      // Controlled local sandbox HTML pages for Phase 2 browser extraction testing
      if (pathname.startsWith('/controlled/') && method === 'GET') {
        const page = renderControlledSandboxPage(pathname, url.searchParams);
        if (!page) throw new HttpRequestError(404, 'SANDBOX_PAGE_NOT_FOUND', 'Controlled sandbox fixture not found.');
        sendHtml(response, 200, page.html);
        return;
      }

      // Prevent extension origins from calling Studio-only control actions
      if (originCheck.isExtension && (isStudioControlPath(pathname, method) || pathname === '/api/studio/session')) {
        throw new HttpRequestError(403, 'STUDIO_ORIGIN_REQUIRED', 'This control endpoint cannot be called from an extension origin.');
      }

      if (pathname === '/health' && method === 'GET') {
        const status = pairing.status();
        sendJson(response, 200, {
          ok: true,
          service: 'browser-acquisition-service',
          mode: 'browser_extension',
          contractVersion: ACQUISITION_CONTRACT_VERSION,
          paired: status.paired,
          connected: status.connected,
          activeJobs: execution.activeCount(),
          hasPendingPairingCode: pairing.hasActiveCode(),
          recipeCount: recipes.list().length,
        });
        return;
      }

      if (pathname === '/api/studio/session' && method === 'POST') {
        const issued = studioSessions.issueSession();
        sendJson(response, 201, issued);
        return;
      }

      if (pathname === '/api/pairing' && method === 'GET') {
        const status = pairing.status();
        sendJson(response, 200, {
          ...status,
          hasPendingPairingCode: pairing.hasActiveCode(),
          currentJob: execution.currentSummary() ?? null,
        });
        return;
      }

      if (pathname === '/api/pairing/code' && method === 'POST') {
        studioSessions.authenticateStudio(request.headers['x-studio-token']);
        const generated = pairing.createPairingCode();
        sendJson(response, 201, generated);
        return;
      }

      if (pathname === '/api/pairing/complete' && method === 'POST') {
        const raw = await readJsonBody(request, 16_384);
        if (!isRow(raw) || typeof raw['code'] !== 'string' || typeof raw['extensionId'] !== 'string') {
          throw new HttpRequestError(400, 'INVALID_PAIRING_PAYLOAD', 'Expected { code, extensionId } JSON body.');
        }
        if (originCheck.isExtension && origin) {
          const originExtId = origin.slice('chrome-extension://'.length);
          if (originExtId !== raw['extensionId']) {
            throw new HttpRequestError(403, 'EXTENSION_ORIGIN_MISMATCH', 'Origin extension ID does not match submitted extensionId.');
          }
        }
        const session = pairing.completePairing({
          code: raw['code'],
          extensionId: raw['extensionId'],
          ...(typeof raw['browser'] === 'string' ? { browser: raw['browser'] } : {}),
          ...(typeof raw['extensionVersion'] === 'string' ? { extensionVersion: raw['extensionVersion'] } : {}),
          ...(isRow(raw['capabilities']) ? {
            capabilities: {
              ...(typeof raw['capabilities']['manifestVersion'] === 'number' ? { manifestVersion: raw['capabilities']['manifestVersion'] } : {}),
              ...(typeof raw['capabilities']['tabsTracking'] === 'boolean' ? { tabsTracking: raw['capabilities']['tabsTracking'] } : {}),
              ...(typeof raw['capabilities']['runtimePermissions'] === 'boolean' ? { runtimePermissions: raw['capabilities']['runtimePermissions'] } : {}),
              ...(typeof raw['capabilities']['syntheticHandoffSmoke'] === 'boolean' ? { syntheticHandoffSmoke: raw['capabilities']['syntheticHandoffSmoke'] } : {}),
            },
          } : {}),
        });
        sendJson(response, 201, session);
        return;
      }

      if (pathname === '/api/pairing' && method === 'DELETE') {
        if (originCheck.isExtension || request.headers.authorization) {
          pairing.authenticateExtension(request.headers.authorization, origin);
        } else {
          studioSessions.authenticateStudio(request.headers['x-studio-token']);
        }
        const result = pairing.revoke();
        const failedJobs = execution.failActiveJobsOnRevocation();
        sendJson(response, 200, { ...result, failedJobs });
        return;
      }

      // Extension-authenticated endpoints
      if (isExtensionPath(pathname)) {
        const auth = pairing.authenticateExtension(request.headers.authorization, origin);

        if (pathname === '/api/extension/heartbeat' && method === 'POST') {
          const raw = await readJsonBody(request, 64_000);
          if (!isRow(raw)) throw new HttpRequestError(400, 'INVALID_BODY', 'Expected JSON object.');
          const trackedTabs = Array.isArray(raw['trackedTabs'])
            ? raw['trackedTabs'].filter((t): t is Record<string, unknown> => isRow(t) && typeof t['tabId'] === 'number' && typeof t['active'] === 'boolean')
              .map(t => ({
                tabId: t['tabId'] as number,
                active: t['active'] as boolean,
                ...(typeof t['urlOrigin'] === 'string' ? { urlOrigin: t['urlOrigin'] } : {}),
                ...(typeof t['jobId'] === 'string' ? { jobId: t['jobId'] } : {}),
              }))
            : undefined;
          const publicStatus = pairing.recordHeartbeat(auth.sessionId, {
            ...(trackedTabs ? { trackedTabs } : {}),
          });
          sendJson(response, 200, {
            ...publicStatus,
            currentJob: execution.currentSummary() ?? null,
          });
          return;
        }

        if (pathname === '/api/extension/poll' && method === 'POST') {
          pairing.recordHeartbeat(auth.sessionId, {});
          const claimed = execution.claimNextQueuedJob();
          const visualPick = execution.claimPendingVisualPick();
          const currentActive = execution.currentSummary();
          sendJson(response, 200, {
            job: claimed ? {
              id: claimed.id,
              actorId: claimed.actorId,
              input: claimed.input,
              executionMode: claimed.executionMode,
              maxConcurrency: claimed.maxConcurrency,
              sourceType: claimed.sourceType,
              ...(claimed.targetUrl ? { targetUrl: claimed.targetUrl } : {}),
              ...(claimed.targetUrls ? { targetUrls: claimed.targetUrls } : {}),
              ...(claimed.requiredOrigin ? { requiredOrigin: claimed.requiredOrigin } : {}),
            } : null,
            activeJobControl: currentActive ? { id: currentActive.id, state: currentActive.state } : null,
            visualPick: visualPick ?? null,
            recipes: recipes.list(),
          });
          return;
        }

        const vPickDoneMatch = /^\/api\/extension\/visual-pick\/([a-z0-9_]+)$/u.exec(pathname);
        if (vPickDoneMatch?.[1] && method === 'POST') {
          const raw = await readJsonBody(request, 32_768);
          if (!isRow(raw)) throw new HttpRequestError(400, 'INVALID_BODY', 'Expected JSON object.');
          const completed = execution.completeVisualPick(
            vPickDoneMatch[1],
            (raw['result'] as VisualPickResult | null | undefined) ?? null,
            typeof raw['error'] === 'string' ? raw['error'] : undefined,
          );
          sendJson(response, 200, { visualPick: completed });
          return;
        }

        const statusMatch = /^\/api\/extension\/jobs\/([a-z0-9_]+)\/status$/u.exec(pathname);
        if (statusMatch?.[1] && method === 'POST') {
          const raw = await readJsonBody(request, 131_072);
          if (!isRow(raw) || typeof raw['state'] !== 'string') {
            throw new HttpRequestError(400, 'INVALID_JOB_STATUS', 'Expected { state } JSON payload.');
          }
          const state = raw['state'];
          if (state !== 'AWAITING_SITE_PERMISSION' && state !== 'RUNNING' && state !== 'PAUSED' && state !== 'FAILED') {
            throw new HttpRequestError(400, 'INVALID_JOB_STATE', `Unsupported state transition "${state}".`);
          }
          const targetUpdates = parseTargetUpdates(raw['targetUpdates']);
          const poolStats = parsePoolStats(raw['poolStats']);
          const job = execution.updateJobStatus(statusMatch[1], {
            state,
            ...(typeof raw['statusMessage'] === 'string' ? { statusMessage: raw['statusMessage'] } : {}),
            ...(typeof raw['requiredOrigin'] === 'string' ? { requiredOrigin: raw['requiredOrigin'] } : {}),
            ...(typeof raw['tabId'] === 'number' && Number.isInteger(raw['tabId']) && raw['tabId'] >= 0 ? { tabId: raw['tabId'] } : {}),
            ...(isRow(raw['progress']) ? { progress: raw['progress'] } : {}),
            ...(targetUpdates ? { targetUpdates } : {}),
            ...(poolStats ? { poolStats } : {}),
            ...(isRow(raw['error']) && typeof raw['error']['code'] === 'string' && typeof raw['error']['message'] === 'string' ? {
              error: {
                code: raw['error']['code'],
                message: raw['error']['message'],
                stage: 'extension',
              },
            } : {}),
          });
          sendJson(response, 200, { job: execution.summary(job), controlState: job.state });
          return;
        }

        const transferMatch = /^\/api\/extension\/jobs\/([a-z0-9_]+)\/transfer$/u.exec(pathname);
        if (transferMatch?.[1] && method === 'POST') {
          const raw = await readJsonBody(request);
          if (!isRow(raw) || typeof raw['transferSeq'] !== 'number') {
            throw new HttpRequestError(400, 'INVALID_TRANSFER_PAYLOAD', 'Expected { transferSeq } JSON payload.');
          }
          const transferTargetUpdates = parseTargetUpdates(raw['targetUpdates']);
          const transferPoolStats = parsePoolStats(raw['poolStats']);
          const ack = execution.appendTransferChunk(transferMatch[1], {
            transferSeq: raw['transferSeq'],
            ...(isRow(raw['partialSourceData']) ? { partialSourceData: raw['partialSourceData'] as Record<string, Row[]> } : {}),
            ...(isRow(raw['fieldProvenance']) ? { fieldProvenance: raw['fieldProvenance'] as Record<string, FieldProvenance> } : {}),
            ...(isRow(raw['progress']) ? { progress: raw['progress'] } : {}),
            ...(transferTargetUpdates ? { targetUpdates: transferTargetUpdates } : {}),
            ...(transferPoolStats ? { poolStats: transferPoolStats } : {}),
            ...(typeof raw['finalize'] === 'boolean' ? { finalize: raw['finalize'] } : {}),
            ...(typeof raw['sourceType'] === 'string' ? { sourceType: raw['sourceType'] } : {}),
            ...(isRow(raw['provenance']) && typeof raw['provenance']['sourceLabel'] === 'string' && typeof raw['provenance']['capturedAt'] === 'string'
              ? {
                provenance: {
                  sourceLabel: raw['provenance']['sourceLabel'],
                  capturedAt: raw['provenance']['capturedAt'],
                  ...(typeof raw['provenance']['sourceUrl'] === 'string' ? { sourceUrl: raw['provenance']['sourceUrl'] } : {}),
                  ...(typeof raw['provenance']['tabId'] === 'number' ? { tabId: raw['provenance']['tabId'] } : {}),
                  ...(typeof raw['provenance']['synthetic'] === 'boolean' ? { synthetic: raw['provenance']['synthetic'] } : {}),
                },
              }
              : {}),
            ...(isRow(raw['clientClaimedRights']) ? { clientClaimedRights: raw['clientClaimedRights'] } : {}),
          });
          sendJson(response, 200, {
            acked: ack.acked,
            transferSeq: ack.transferSeq,
            bufferedCount: ack.bufferedCount,
            controlState: ack.controlState,
            job: execution.summary(ack.job),
          });
          return;
        }

        const resultMatch = /^\/api\/extension\/jobs\/([a-z0-9_]+)\/result$/u.exec(pathname);
        if (resultMatch?.[1] && method === 'POST') {
          const raw = await readJsonBody(request);
          if (!isRow(raw) || typeof raw['sourceType'] !== 'string' || !isRow(raw['provenance']) || !isRow(raw['payload'])) {
            throw new HttpRequestError(400, 'INVALID_RESULT_PAYLOAD', 'Expected { sourceType, provenance, payload } JSON payload.');
          }
          if (typeof raw['provenance']['sourceLabel'] !== 'string' || typeof raw['provenance']['capturedAt'] !== 'string') {
            throw new HttpRequestError(400, 'INVALID_PROVENANCE', 'Provenance requires sourceLabel and capturedAt strings.');
          }
          const job = execution.completeJobWithResult(resultMatch[1], {
            sourceType: raw['sourceType'],
            provenance: {
              sourceLabel: raw['provenance']['sourceLabel'],
              capturedAt: raw['provenance']['capturedAt'],
              ...(typeof raw['provenance']['sourceUrl'] === 'string' ? { sourceUrl: raw['provenance']['sourceUrl'] } : {}),
              ...(typeof raw['provenance']['tabId'] === 'number' ? { tabId: raw['provenance']['tabId'] } : {}),
              ...(typeof raw['provenance']['frameOrigin'] === 'string' ? { frameOrigin: raw['provenance']['frameOrigin'] } : {}),
              ...(typeof raw['provenance']['synthetic'] === 'boolean' ? { synthetic: raw['provenance']['synthetic'] } : {}),
              ...(typeof raw['provenance']['notes'] === 'string' ? { notes: raw['provenance']['notes'] } : {}),
            },
            payload: raw['payload'] as { sourceData?: Record<string, Row[]>; sourceHtml?: string },
            ...(isRow(raw['fieldProvenance']) ? { fieldProvenance: raw['fieldProvenance'] as Record<string, FieldProvenance> } : {}),
            ...(isRow(raw['clientClaimedRights']) ? { clientClaimedRights: raw['clientClaimedRights'] } : {}),
          });
          sendJson(response, 200, { job: execution.summary(job) });
          return;
        }

        throw new HttpRequestError(404, 'ROUTE_NOT_FOUND', 'Unknown extension API route.');
      }

      // Recipes endpoints
      if (pathname === '/api/browser/recipes' && method === 'GET') {
        sendJson(response, 200, { recipes: recipes.list() });
        return;
      }
      if (pathname === '/api/browser/recipes' && method === 'POST') {
        studioSessions.authenticateStudio(request.headers['x-studio-token']);
        const raw = await readJsonBody(request, 64_000);
        if (!isRow(raw) || typeof raw['name'] !== 'string' || typeof raw['hostPattern'] !== 'string' || !Array.isArray(raw['fields'])) {
          throw new HttpRequestError(400, 'INVALID_RECIPE', 'Expected { name, hostPattern, actorIds, mode, fields } JSON payload.');
        }
        const created = recipes.upsert({
          ...(typeof raw['id'] === 'string' ? { id: raw['id'] } : {}),
          name: raw['name'],
          hostPattern: raw['hostPattern'],
          ...(typeof raw['pathPattern'] === 'string' ? { pathPattern: raw['pathPattern'] } : {}),
          actorIds: Array.isArray(raw['actorIds']) ? raw['actorIds'].map(String) : ['*'],
          mode: raw['mode'] === 'list' ? 'list' : 'single',
          ...(typeof raw['itemSelector'] === 'string' ? { itemSelector: raw['itemSelector'] } : {}),
          fields: raw['fields'] as unknown as FieldMappingRule[],
          ...(typeof raw['notes'] === 'string' ? { notes: raw['notes'] } : {}),
        });
        sendJson(response, 201, { recipe: created });
        return;
      }
      const recipeDelMatch = /^\/api\/browser\/recipes\/([a-z0-9_-]+)$/u.exec(pathname);
      if (recipeDelMatch?.[1] && method === 'DELETE') {
        studioSessions.authenticateStudio(request.headers['x-studio-token']);
        const deleted = recipes.delete(recipeDelMatch[1]);
        sendJson(response, deleted ? 200 : 404, { deleted });
        return;
      }

      // Visual field picker trigger & status
      if (pathname === '/api/browser/visual-pick' && method === 'POST') {
        studioSessions.authenticateStudio(request.headers['x-studio-token']);
        const raw = await readJsonBody(request, 8_192);
        const targetUrl = isRow(raw) && typeof raw['targetUrl'] === 'string' ? raw['targetUrl'] : undefined;
        const pick = execution.requestVisualPick(targetUrl);
        sendJson(response, 202, { visualPick: pick });
        return;
      }
      const vPickGetMatch = /^\/api\/browser\/visual-pick\/([a-z0-9_]+)$/u.exec(pathname);
      if (vPickGetMatch?.[1] && method === 'GET') {
        const pick = execution.getVisualPick(vPickGetMatch[1]);
        if (!pick) throw new HttpRequestError(404, 'VISUAL_PICK_NOT_FOUND', 'Unknown visual pick session.');
        sendJson(response, 200, { visualPick: pick });
        return;
      }

      // Studio job submission & lifecycle
      if (pathname === '/api/browser/runs' && method === 'POST') {
        studioSessions.authenticateStudio(request.headers['x-studio-token']);
        const raw = await readJsonBody(request);
        if (!isRow(raw) || typeof raw['actorId'] !== 'string' || !isRow(raw['input'])) {
          throw new HttpRequestError(400, 'INVALID_RUN_PAYLOAD', 'Expected { actorId, input } JSON payload.');
        }
        const executionMode: BrowserExecutionMode = raw['executionMode'] === 'synthetic_contract_smoke'
          ? 'synthetic_contract_smoke'
          : 'controlled_local_page';
        const status = pairing.status();
        const job = execution.enqueueJob({
          actorId: raw['actorId'],
          input: raw['input'],
          executionMode,
          ...(typeof raw['maxConcurrency'] === 'number' && Number.isFinite(raw['maxConcurrency'])
            ? { maxConcurrency: raw['maxConcurrency'] }
            : {}),
          serviceBaseUrl,
          recipes: recipes.list(),
          ...(typeof raw['targetUrl'] === 'string' ? { targetUrl: raw['targetUrl'] } : {}),
          ...(typeof raw['requiredOrigin'] === 'string' ? { requiredOrigin: raw['requiredOrigin'] } : {}),
          paired: status.paired,
        });
        sendJson(response, 202, { job: execution.summary(job) });
        return;
      }

      const runMatch = /^\/api\/browser\/runs\/([a-z0-9_]+)(\/pause|\/resume|\/cancel|\/export)?$/u.exec(pathname);
      if (runMatch?.[1]) {
        const jobId = runMatch[1];
        const action = runMatch[2];
        if (!action && method === 'GET') {
          const job = execution.getJob(jobId);
          if (!job) throw new HttpRequestError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
          sendJson(response, 200, { job: execution.summary(job) });
          return;
        }
        if (action === '/pause' && method === 'POST') {
          studioSessions.authenticateStudio(request.headers['x-studio-token']);
          const job = execution.pauseJob(jobId);
          sendJson(response, 200, { job: execution.summary(job) });
          return;
        }
        if (action === '/resume' && method === 'POST') {
          studioSessions.authenticateStudio(request.headers['x-studio-token']);
          const job = execution.resumeJob(jobId);
          sendJson(response, 200, { job: execution.summary(job) });
          return;
        }
        if (action === '/cancel' && method === 'POST') {
          studioSessions.authenticateStudio(request.headers['x-studio-token']);
          const job = execution.cancelJob(jobId);
          sendJson(response, 200, { job: execution.summary(job) });
          return;
        }
        if (action === '/export' && method === 'GET') {
          studioSessions.authenticateStudio(request.headers['x-studio-token']);
          const format = parseFormat(url.searchParams);
          const job = execution.requireExportableJob(jobId);
          if (format === 'json') {
            sendJson(response, 200, {
              actor: job.actorId,
              jobId: job.id,
              contractVersion: job.contractVersion,
              usageRights: job.usageRights,
              provenance: job.provenance,
              rowCount: job.rowCount ?? 0,
              rows: job.rows ?? [],
            });
            return;
          }
          response.writeHead(200, {
            'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/x-ndjson; charset=utf-8',
            'Content-Disposition': `attachment; filename="${job.actorId}-browser.${format}"`,
            'X-Actor-Row-Count': String(job.rowCount ?? 0),
          });
          for (const chunk of exportRows(job.rows ?? [], format)) response.write(chunk);
          response.end();
          return;
        }
      }

      throw new HttpRequestError(404, 'ROUTE_NOT_FOUND', 'Unknown Browser Acquisition Service route.');
    } catch (error) {
      if (error instanceof HttpRequestError || error instanceof PairingError || error instanceof JobManagerError) {
        sendJson(response, error.status, {
          error: {
            code: error.code,
            message: error.message,
          },
        });
        return;
      }
      sendJson(response, 500, {
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Unexpected server error.',
        },
      });
    }
  });
}
