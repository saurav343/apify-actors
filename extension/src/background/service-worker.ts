import {
  DEFAULT_SERVICE_URL,
  DEFAULT_STUDIO_URL,
  isRecord,
  isValidExtensionMessage,
  normalizeBaseUrl,
} from '../shared/protocol.ts';
import type {
  AgentStateSnapshot,
  ExtensionJobSummary,
} from '../shared/protocol.ts';
import { BrowserTabPool } from './tab-pool.ts';

interface StoredSession {
  serviceUrl: string;
  studioUrl: string;
  sessionId?: string;
  token?: string;
  pairedAt?: string;
  lastHeartbeatAt?: string;
  lastError?: string;
  serviceReachable?: boolean;
  connected?: boolean;
  currentJob?: ExtensionJobSummary;
}

interface DispatchedJob {
  id: string;
  actorId: string;
  input: Record<string, unknown>;
  executionMode: 'synthetic_contract_smoke' | 'controlled_local_page';
  maxConcurrency?: number;
  sourceType?: string;
  targetUrl?: string;
  targetUrls?: string[];
  requiredOrigin?: string;
}

interface TargetExecutionUpdate {
  index: number;
  targetUrl: string;
  state: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  workerTabId?: number;
  durationMs?: number;
  error?: string;
}

interface VisualPickTask {
  id: string;
  targetUrl?: string;
}

const STORAGE_KEY = 'actor_studio_agent_state';
const POLL_ALARM = 'actor-studio-poll';

let busyJobId: string | undefined;
let busyPickId: string | undefined;

async function loadState(): Promise<StoredSession> {
  const data = await chrome.storage.local.get<Record<string, unknown>>(STORAGE_KEY);
  const saved = data[STORAGE_KEY];
  if (!isRecord(saved)) {
    return { serviceUrl: DEFAULT_SERVICE_URL, studioUrl: DEFAULT_STUDIO_URL };
  }
  return {
    serviceUrl: typeof saved['serviceUrl'] === 'string' ? saved['serviceUrl'] : DEFAULT_SERVICE_URL,
    studioUrl: typeof saved['studioUrl'] === 'string' ? saved['studioUrl'] : DEFAULT_STUDIO_URL,
    ...(typeof saved['sessionId'] === 'string' ? { sessionId: saved['sessionId'] } : {}),
    ...(typeof saved['token'] === 'string' ? { token: saved['token'] } : {}),
    ...(typeof saved['pairedAt'] === 'string' ? { pairedAt: saved['pairedAt'] } : {}),
    ...(typeof saved['lastHeartbeatAt'] === 'string' ? { lastHeartbeatAt: saved['lastHeartbeatAt'] } : {}),
    ...(typeof saved['lastError'] === 'string' ? { lastError: saved['lastError'] } : {}),
    ...(typeof saved['serviceReachable'] === 'boolean' ? { serviceReachable: saved['serviceReachable'] } : {}),
    ...(typeof saved['connected'] === 'boolean' ? { connected: saved['connected'] } : {}),
    ...(isRecord(saved['currentJob']) ? { currentJob: saved['currentJob'] as unknown as ExtensionJobSummary } : {}),
  };
}

async function saveState(next: StoredSession): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
}

async function clearSessionKeepSettings(reason?: string): Promise<StoredSession> {
  const current = await loadState();
  const next: StoredSession = {
    serviceUrl: current.serviceUrl,
    studioUrl: current.studioUrl,
    serviceReachable: current.serviceReachable ?? false,
    connected: false,
    ...(reason ? { lastError: reason } : {}),
  };
  await saveState(next);
  return next;
}

async function buildSnapshot(state: StoredSession): Promise<AgentStateSnapshot> {
  const allPerms = await chrome.permissions.getAll().catch(() => ({ origins: [] as string[] }));
  return {
    serviceUrl: state.serviceUrl,
    studioUrl: state.studioUrl,
    paired: Boolean(state.token && state.sessionId),
    connected: Boolean(state.token && state.connected),
    serviceReachable: Boolean(state.serviceReachable),
    extensionId: chrome.runtime.id,
    ...(state.sessionId ? { sessionId: state.sessionId } : {}),
    ...(state.pairedAt ? { pairedAt: state.pairedAt } : {}),
    ...(state.lastHeartbeatAt ? { lastHeartbeatAt: state.lastHeartbeatAt } : {}),
    ...(state.lastError ? { lastError: state.lastError } : {}),
    ...(state.currentJob ? { currentJob: state.currentJob } : {}),
    grantedOrigins: allPerms.origins ?? [],
  };
}

async function collectTrackedTabs(activeJobId?: string): Promise<{ tabId: number; urlOrigin?: string; jobId?: string; active: boolean }[]> {
  try {
    const tabs = await chrome.tabs.query({ active: true });
    return tabs
      .filter((t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number')
      .slice(0, 10)
      .map(t => {
        let urlOrigin: string | undefined;
        if (t.url) {
          try {
            const parsed = new URL(t.url);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
              urlOrigin = parsed.origin;
            }
          } catch {
            // ignore non-http URLs
          }
        }
        return {
          tabId: t.id,
          active: t.active,
          ...(urlOrigin ? { urlOrigin } : {}),
          ...(activeJobId ? { jobId: activeJobId } : {}),
        };
      });
  } catch {
    return [];
  }
}

async function serviceFetch(
  state: StoredSession,
  path: string,
  options?: { method?: string; body?: unknown; auth?: boolean },
): Promise<{ status: number; ok: boolean; json: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options?.auth && state.token) headers['Authorization'] = `Bearer ${state.token}`;
  const response = await fetch(`${state.serviceUrl}${path}`, {
    method: options?.method ?? 'GET',
    headers,
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const parsed = await response.json().catch(() => ({})) as unknown;
  return {
    status: response.status,
    ok: response.ok,
    json: isRecord(parsed) ? parsed : {},
  };
}

async function waitForTabComplete(tabId: number, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    if (!tab) {
      throw new Error('Target browser tab was closed before extraction.');
    }
    if (tab.status === 'complete' && tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  throw new Error('Timed out waiting for target browser tab to finish loading.');
}

async function waitIfPausedOrCancelled(state: StoredSession, jobId: string): Promise<'continue' | 'cancelled'> {
  for (let i = 0; i < 600; i++) {
    const check = await serviceFetch(state, `/api/browser/runs/${jobId}`);
    if (!check.ok || !isRecord(check.json['job'])) return 'continue';
    const remoteState = String(check.json['job']['state'] ?? 'RUNNING');
    if (remoteState === 'CANCELLED' || remoteState === 'FAILED') return 'cancelled';
    if (remoteState !== 'PAUSED') return 'continue';
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  return 'continue';
}

async function runControlledBrowserExtraction(
  state: StoredSession,
  job: DispatchedJob,
  recipes: unknown[],
): Promise<void> {
  const urls = job.targetUrls?.length ? job.targetUrls : job.targetUrl ? [job.targetUrl] : [];
  if (!urls.length) {
    await serviceFetch(state, `/api/extension/jobs/${job.id}/status`, {
      method: 'POST',
      auth: true,
      body: {
        state: 'FAILED',
        error: { code: 'NO_TARGET_URL', message: 'No authorized target page URL resolved for this run.' },
      },
    });
    return;
  }

  const maxConcurrency = Math.min(4, Math.max(1, Math.trunc(job.maxConcurrency ?? 1)));
  const pool = new BrowserTabPool(maxConcurrency);
  let targetHost = '';
  try { targetHost = new URL(urls[0]!).hostname.toLowerCase(); } catch { targetHost = ''; }
  const sourceLabel = job.sourceType === 'permitted_external_public_page'
    ? (targetHost === 'www.wikidata.org'
      ? 'Wikidata Public Entity (www.wikidata.org · CC0)'
      : targetHost
        ? `Permitted Public Website (${targetHost})`
        : 'Permitted Public Browser Page')
    : 'Browser Extension Controlled Sandbox';
  const targetStates: TargetExecutionUpdate[] = urls.map((targetUrl, index) => ({
    index,
    targetUrl,
    state: 'PENDING',
  }));

  let seq = 0;
  let completedTargets = 0;
  let succeededTargets = 0;
  let failedTargets = 0;
  let cancelledByRemote = false;
  let lastExtractedUrl: string | undefined;
  let lastExtractedAt = new Date().toISOString();
  let lastTabId: number | undefined;
  let lastFailureMessage = 'Browser extraction failed.';
  let nextIndex = 0;
  let transferChain: Promise<void> = Promise.resolve();

  const enqueueTransfer = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = transferChain.then(fn, fn);
    transferChain = next.then(() => undefined, () => undefined);
    return next;
  };

  await serviceFetch(state, `/api/extension/jobs/${job.id}/status`, {
    method: 'POST',
    auth: true,
    body: {
      state: 'RUNNING',
      statusMessage: `Scheduled ${urls.length} target(s) across ${maxConcurrency} worker tab(s)...`,
      progress: {
        phase: 'running',
        completed: 0,
        total: urls.length,
        message: `Starting scheduler (${maxConcurrency} worker${maxConcurrency > 1 ? 's' : ''})`,
      },
      poolStats: pool.stats(),
    },
  });

  const worker = async (): Promise<void> => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= urls.length) return;

      const control = await waitIfPausedOrCancelled(state, job.id);
      if (control === 'cancelled') {
        cancelledByRemote = true;
        targetStates[idx] = { index: idx, targetUrl: urls[idx]!, state: 'CANCELLED' };
        return;
      }

      const targetUrl = urls[idx]!;
      const itemStart = Date.now();
      let acquired: { tabId: number; reused: boolean } | undefined;

      try {
        acquired = await pool.acquireTab(targetUrl);
        const tabId = acquired.tabId;
        lastTabId = tabId;
        targetStates[idx] = { index: idx, targetUrl, state: 'RUNNING', workerTabId: tabId };

        await pool.waitForNavigationComplete(tabId, targetUrl, acquired.reused, 20_000);

        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content-agent.js'],
        });

        const execResults = await chrome.scripting.executeScript({
          target: { tabId },
          func: (actorId: string, actorInput: Record<string, unknown>, recipeList: unknown[]) => {
            const fn = (window as unknown as {
              __actorStudioExtract?: (p: { actorId: string; input: Record<string, unknown>; recipes: unknown[] }) => Promise<unknown>;
            }).__actorStudioExtract;
            if (!fn) throw new Error('Universal extractor page agent missing after script injection.');
            return fn({ actorId, input: actorInput, recipes: recipeList });
          },
          args: [job.actorId, job.input, recipes],
        });

        const extracted = execResults[0]?.result;
        if (!isRecord(extracted) || !isRecord(extracted['collectionPayload'])) {
          throw new Error('Universal extractor returned an empty or malformed extraction payload.');
        }

        pool.releaseTab(tabId);

        const controlAfter = await waitIfPausedOrCancelled(state, job.id);
        if (controlAfter === 'cancelled') {
          cancelledByRemote = true;
          targetStates[idx] = { index: idx, targetUrl, state: 'CANCELLED', workerTabId: tabId };
          return;
        }

        const durationMs = Math.max(0, Date.now() - itemStart);
        targetStates[idx] = { index: idx, targetUrl, state: 'COMPLETED', workerTabId: tabId, durationMs };

        await enqueueTransfer(async () => {
          seq++;
          completedTargets++;
          succeededTargets++;
          lastExtractedUrl = targetUrl;
          if (typeof extracted['extractedAt'] === 'string') lastExtractedAt = extracted['extractedAt'];

          const transferRes = await serviceFetch(state, `/api/extension/jobs/${job.id}/transfer`, {
            method: 'POST',
            auth: true,
            body: {
              transferSeq: seq,
              partialSourceData: extracted['collectionPayload'],
              ...(isRecord(extracted['fieldProvenance']) ? { fieldProvenance: extracted['fieldProvenance'] } : {}),
              targetUpdates: [targetStates[idx]!],
              poolStats: pool.stats(),
              progress: {
                phase: 'extracting',
                completed: completedTargets,
                total: urls.length,
                message: `Transferred ${completedTargets} of ${urls.length}`,
              },
              finalize: false,
              sourceType: job.sourceType ?? 'controlled_local_page',
              provenance: {
                sourceLabel,
                sourceUrl: targetUrl,
                tabId,
                capturedAt: lastExtractedAt,
              },
            },
          });

          if (!transferRes.ok || transferRes.json['acked'] !== true) {
            throw new Error('Mode B backend failed to acknowledge extracted record transfer.');
          }
          if (isRecord(transferRes.json['job'])) {
            const latest = await loadState();
            await saveState({ ...latest, currentJob: transferRes.json['job'] as unknown as ExtensionJobSummary });
          }
        });
      } catch (error) {
        if (acquired) {
          await pool.discardTab(acquired.tabId);
        }
        const message = error instanceof Error ? error.message : 'Browser extraction failed.';
        lastFailureMessage = message;
        const durationMs = Math.max(0, Date.now() - itemStart);
        targetStates[idx] = {
          index: idx,
          targetUrl,
          state: 'FAILED',
          ...(acquired ? { workerTabId: acquired.tabId } : {}),
          durationMs,
          error: message,
        };
        await enqueueTransfer(async () => {
          completedTargets++;
          failedTargets++;
          await serviceFetch(state, `/api/extension/jobs/${job.id}/status`, {
            method: 'POST',
            auth: true,
            body: {
              state: 'RUNNING',
              targetUpdates: [targetStates[idx]!],
              poolStats: pool.stats(),
              progress: {
                phase: 'extracting',
                completed: completedTargets,
                total: urls.length,
                message: `Processed ${completedTargets} of ${urls.length} (${failedTargets} failed)`,
              },
            },
          }).catch(() => undefined);
        });
      }
    }
  };

  try {
    const workerCount = Math.min(maxConcurrency, urls.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  } finally {
    await pool.cleanupAll();
  }

  if (cancelledByRemote) return;

  const finalStats = pool.stats();
  if (succeededTargets === 0) {
    await serviceFetch(state, `/api/extension/jobs/${job.id}/status`, {
      method: 'POST',
      auth: true,
      body: {
        state: 'FAILED',
        targetUpdates: targetStates,
        poolStats: finalStats,
        error: {
          code: 'TAB_EXTRACTION_FAILED',
          message: lastFailureMessage,
        },
      },
    });
    return;
  }

  seq++;
  const finalizeRes = await serviceFetch(state, `/api/extension/jobs/${job.id}/transfer`, {
    method: 'POST',
    auth: true,
    body: {
      transferSeq: seq,
      targetUpdates: targetStates,
      poolStats: finalStats,
      progress: {
        phase: 'finalizing',
        completed: urls.length,
        total: urls.length,
        message: failedTargets > 0
          ? `Finalizing partial batch (${succeededTargets}/${urls.length} succeeded)`
          : `Finalizing ${urls.length} extracted target(s)`,
      },
      finalize: true,
      sourceType: job.sourceType ?? 'controlled_local_page',
      provenance: {
        sourceLabel,
        ...(lastExtractedUrl ? { sourceUrl: lastExtractedUrl } : {}),
        ...(lastTabId !== undefined ? { tabId: lastTabId } : {}),
        capturedAt: lastExtractedAt,
      },
    },
  });
  if (finalizeRes.ok && isRecord(finalizeRes.json['job'])) {
    const latest = await loadState();
    await saveState({ ...latest, currentJob: finalizeRes.json['job'] as unknown as ExtensionJobSummary });
  }
}

async function runAuthorizedJobAfterPermission(
  state: StoredSession,
  job: DispatchedJob,
  recipes: unknown[],
): Promise<void> {
  if (job.executionMode === 'synthetic_contract_smoke') {
    const tabs = await collectTrackedTabs(job.id);
    const activeTabId = tabs[0]?.tabId;

    await serviceFetch(state, `/api/extension/jobs/${job.id}/status`, {
      method: 'POST',
      auth: true,
      body: {
        state: 'RUNNING',
        ...(activeTabId !== undefined ? { tabId: activeTabId } : {}),
        statusMessage: 'Running developer diagnostic contract smoke...',
      },
    });

    const submittedUsername = typeof job.input['username'] === 'string' && job.input['username'].trim()
      ? job.input['username'].trim()
      : 'synthetic-handoff-user';

    const resultRes = await serviceFetch(state, `/api/extension/jobs/${job.id}/result`, {
      method: 'POST',
      auth: true,
      body: {
        sourceType: 'synthetic_contract_smoke',
        provenance: {
          sourceLabel: 'Developer Diagnostic Synthetic Smoke (Not Live Data)',
          sourceUrl: job.targetUrl ?? `${state.serviceUrl}/smoke`,
          ...(activeTabId !== undefined ? { tabId: activeTabId } : {}),
          frameOrigin: state.serviceUrl,
          synthetic: true,
          capturedAt: new Date().toISOString(),
        },
        payload: {
          sourceData: job.actorId === '01-profile-detail' ? {
            profiles: [{
              username: submittedUsername,
              public_identifier: submittedUsername,
              first_name: 'Synthetic',
              last_name: 'Verification',
              fullname: 'Synthetic Verification Profile',
              headline: 'Developer Diagnostic Contract Smoke (Not Live Data)',
              location: { full: 'Local Loopback Verification' },
            }],
          } : undefined,
        },
      },
    });

    if (resultRes.ok && isRecord(resultRes.json['job'])) {
      const latest = await loadState();
      await saveState({ ...latest, currentJob: resultRes.json['job'] as unknown as ExtensionJobSummary });
    }
    return;
  }

  await runControlledBrowserExtraction(state, job, recipes);
}

async function executeDispatchedJob(state: StoredSession, job: DispatchedJob, recipes: unknown[]): Promise<void> {
  if (busyJobId === job.id) return;
  busyJobId = job.id;
  try {
    if (job.requiredOrigin) {
      const granted = await chrome.permissions.contains({ origins: [job.requiredOrigin] }).catch(() => false);
      if (!granted) {
        const res = await serviceFetch(state, `/api/extension/jobs/${job.id}/status`, {
          method: 'POST',
          auth: true,
          body: {
            state: 'AWAITING_SITE_PERMISSION',
            requiredOrigin: job.requiredOrigin,
            statusMessage: `Click "Grant site permission" in the extension popup for ${job.requiredOrigin}.`,
          },
        });
        if (res.ok && isRecord(res.json['job'])) {
          const current = await loadState();
          await saveState({ ...current, currentJob: res.json['job'] as unknown as ExtensionJobSummary });
        }
        return;
      }
    }

    await runAuthorizedJobAfterPermission(state, job, recipes);
  } finally {
    if (busyJobId === job.id) busyJobId = undefined;
  }
}

async function handleVisualPickTask(state: StoredSession, pick: VisualPickTask): Promise<void> {
  if (busyPickId === pick.id) return;
  busyPickId = pick.id;
  try {
    const activeTabs = await chrome.tabs.query({ active: true });
    let tabId = activeTabs.find(t => typeof t.id === 'number' && t.url?.startsWith('http'))?.id;
    let openedTempTab = false;
    if (pick.targetUrl) {
      const created = await chrome.tabs.create({ url: pick.targetUrl, active: true });
      if (created.id !== undefined) {
        tabId = created.id;
        openedTempTab = true;
        await waitForTabComplete(tabId, 15_000);
      }
    }
    if (tabId === undefined) {
      throw new Error('No active HTTP browser tab available for visual field picking.');
    }
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-agent.js'],
    });
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const fn = (window as unknown as { __actorStudioVisualPick?: () => Promise<unknown> }).__actorStudioVisualPick;
        if (!fn) throw new Error('Visual mapper overlay unavailable.');
        return fn();
      },
    });
    await serviceFetch(state, `/api/extension/visual-pick/${pick.id}`, {
      method: 'POST',
      auth: true,
      body: { result: res[0]?.result ?? null },
    });
    if (openedTempTab && tabId !== undefined) {
      await chrome.tabs.remove(tabId).catch(() => undefined);
    }
  } catch (error) {
    await serviceFetch(state, `/api/extension/visual-pick/${pick.id}`, {
      method: 'POST',
      auth: true,
      body: { result: null, error: error instanceof Error ? error.message : 'Visual pick failed.' },
    }).catch(() => undefined);
  } finally {
    if (busyPickId === pick.id) busyPickId = undefined;
  }
}

async function syncOnce(): Promise<AgentStateSnapshot> {
  let state = await loadState();
  if (!state.token || !state.sessionId) {
    try {
      const health = await serviceFetch(state, '/health');
      state = {
        ...state,
        serviceReachable: health.ok,
        connected: false,
      };
      if (isRecord(health.json) && health.json['paired'] === false && state.currentJob) {
        delete state.currentJob;
      }
      await saveState(state);
    } catch {
      state = { ...state, serviceReachable: false, connected: false };
      await saveState(state);
    }
    return buildSnapshot(state);
  }

  try {
    const trackedTabs = await collectTrackedTabs(state.currentJob?.id);
    const hb = await serviceFetch(state, '/api/extension/heartbeat', {
      method: 'POST',
      auth: true,
      body: { trackedTabs },
    });
    if (hb.status === 401 || hb.status === 403) {
      state = await clearSessionKeepSettings('Session expired or revoked by Actor Studio.');
      return buildSnapshot(state);
    }
    if (!hb.ok) {
      state = { ...state, serviceReachable: false, connected: false, lastError: `Service error (${hb.status})` };
      await saveState(state);
      return buildSnapshot(state);
    }

    const currentJob = isRecord(hb.json['currentJob'])
      ? (hb.json['currentJob'] as unknown as ExtensionJobSummary)
      : undefined;
    state = {
      ...state,
      serviceReachable: true,
      connected: Boolean(hb.json['connected']),
      ...(typeof hb.json['lastHeartbeatAt'] === 'string' ? { lastHeartbeatAt: hb.json['lastHeartbeatAt'] } : {}),
      ...(currentJob ? { currentJob } : {}),
    };
    if (!currentJob) delete state.currentJob;
    delete state.lastError;
    await saveState(state);

    const poll = await serviceFetch(state, '/api/extension/poll', {
      method: 'POST',
      auth: true,
      body: {},
    });
    if (poll.ok) {
      const recipeList = Array.isArray(poll.json['recipes']) ? poll.json['recipes'] : [];
      if (isRecord(poll.json['visualPick'])) {
        const pick = poll.json['visualPick'] as unknown as VisualPickTask;
        void handleVisualPickTask(state, pick);
      }
      if (isRecord(poll.json['job'])) {
        const job = poll.json['job'] as unknown as DispatchedJob;
        await executeDispatchedJob(state, job, recipeList);
        state = await loadState();
      }
    }
  } catch (error) {
    state = {
      ...state,
      serviceReachable: false,
      connected: false,
      lastError: error instanceof Error ? error.message : 'Mode B service unreachable.',
    };
    await saveState(state);
  }
  return buildSnapshot(state);
}

async function handlePair(code: string, serviceUrlRaw?: string, studioUrlRaw?: string): Promise<AgentStateSnapshot> {
  const current = await loadState();
  const serviceUrl = serviceUrlRaw ? normalizeBaseUrl(serviceUrlRaw, current.serviceUrl) : current.serviceUrl;
  const studioUrl = studioUrlRaw ? normalizeBaseUrl(studioUrlRaw, current.studioUrl) : current.studioUrl;
  const manifest = chrome.runtime.getManifest();
  const nextBase: StoredSession = { ...current, serviceUrl, studioUrl };
  const res = await serviceFetch(nextBase, '/api/pairing/complete', {
    method: 'POST',
    body: {
      code: code.trim().toUpperCase(),
      extensionId: chrome.runtime.id,
      browser: 'Chrome',
      extensionVersion: manifest.version,
      capabilities: {
        manifestVersion: manifest.manifest_version,
        tabsTracking: true,
        runtimePermissions: true,
        syntheticHandoffSmoke: true,
      },
    },
  });
  if (!res.ok) {
    const err = isRecord(res.json['error']) && typeof res.json['error']['message'] === 'string'
      ? res.json['error']['message']
      : `Pairing failed (${res.status}).`;
    throw new Error(err);
  }
  const pairedState: StoredSession = {
    serviceUrl,
    studioUrl,
    sessionId: String(res.json['sessionId'] ?? ''),
    token: String(res.json['token'] ?? ''),
    pairedAt: String(res.json['pairedAt'] ?? new Date().toISOString()),
    lastHeartbeatAt: new Date().toISOString(),
    serviceReachable: true,
    connected: true,
  };
  await saveState(pairedState);
  await chrome.alarms.create(POLL_ALARM, { periodInMinutes: 0.5 });
  return syncOnce();
}

async function handleDisconnect(): Promise<AgentStateSnapshot> {
  const current = await loadState();
  if (current.token) {
    await serviceFetch(current, '/api/pairing', {
      method: 'DELETE',
      auth: true,
    }).catch(() => undefined);
  }
  const cleared = await clearSessionKeepSettings();
  return buildSnapshot(cleared);
}

async function handlePermissionResult(jobId: string, origin: string, granted: boolean): Promise<AgentStateSnapshot> {
  const state = await loadState();
  if (!state.token) {
    throw new Error('Extension is not paired.');
  }
  if (!granted) {
    await serviceFetch(state, `/api/extension/jobs/${jobId}/status`, {
      method: 'POST',
      auth: true,
      body: {
        state: 'FAILED',
        error: {
          code: 'SITE_PERMISSION_DENIED',
          message: `User declined optional browser host permission for ${origin}.`,
        },
      },
    });
    return syncOnce();
  }

  const jobRes = await serviceFetch(state, `/api/browser/runs/${jobId}`);
  const recipesRes = await serviceFetch(state, '/api/browser/recipes');
  const recipeList = recipesRes.ok && Array.isArray(recipesRes.json['recipes']) ? recipesRes.json['recipes'] : [];
  if (jobRes.ok && isRecord(jobRes.json['job'])) {
    const j = jobRes.json['job'];
    const dispatched: DispatchedJob = {
      id: jobId,
      actorId: typeof j['actorId'] === 'string' ? j['actorId'] : '01-profile-detail',
      input: isRecord(j['input']) ? j['input'] : {},
      executionMode: j['executionMode'] === 'synthetic_contract_smoke'
        ? 'synthetic_contract_smoke'
        : 'controlled_local_page',
      ...(typeof j['sourceType'] === 'string' ? { sourceType: j['sourceType'] } : {}),
      ...(typeof j['targetUrl'] === 'string' ? { targetUrl: j['targetUrl'] } : {}),
      ...(Array.isArray(j['targetUrls']) ? { targetUrls: j['targetUrls'].map(String) } : {}),
      ...(typeof j['requiredOrigin'] === 'string' ? { requiredOrigin: j['requiredOrigin'] } : {}),
    };
    await runAuthorizedJobAfterPermission(state, dispatched, recipeList);
  }
  return syncOnce();
}

chrome.runtime.onInstalled.addListener(() => {
  void chrome.alarms.create(POLL_ALARM, { periodInMinutes: 0.5 });
  void syncOnce();
});

chrome.runtime.onStartup.addListener(() => {
  void chrome.alarms.create(POLL_ALARM, { periodInMinutes: 0.5 });
  void syncOnce();
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === POLL_ALARM) {
    void syncOnce();
  }
});

// Keep background recovery running cleanly on service-worker wake
void syncOnce();

chrome.runtime.onMessage.addListener((rawMessage, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    sendResponse({ ok: false, error: 'Unauthorized message sender.' });
    return false;
  }
  if (!isValidExtensionMessage(rawMessage)) {
    sendResponse({ ok: false, error: 'Malformed extension message.' });
    return false;
  }

  void (async () => {
    try {
      switch (rawMessage.type) {
        case 'agent:get_state':
        case 'agent:ping': {
          const snapshot = await syncOnce();
          sendResponse({ ok: true, state: snapshot });
          return;
        }
        case 'agent:pair': {
          const snapshot = await handlePair(rawMessage.code, rawMessage.serviceUrl, rawMessage.studioUrl);
          sendResponse({ ok: true, state: snapshot });
          return;
        }
        case 'agent:disconnect': {
          const snapshot = await handleDisconnect();
          sendResponse({ ok: true, state: snapshot });
          return;
        }
        case 'agent:update_settings': {
          const current = await loadState();
          const serviceUrl = normalizeBaseUrl(rawMessage.serviceUrl, DEFAULT_SERVICE_URL);
          const studioUrl = normalizeBaseUrl(rawMessage.studioUrl, DEFAULT_STUDIO_URL);
          await saveState({ ...current, serviceUrl, studioUrl });
          const snapshot = await syncOnce();
          sendResponse({ ok: true, state: snapshot });
          return;
        }
        case 'agent:permission_result': {
          const snapshot = await handlePermissionResult(rawMessage.jobId, rawMessage.origin, rawMessage.granted);
          sendResponse({ ok: true, state: snapshot });
          return;
        }
      }
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : 'Extension background action failed.',
      });
    }
  })();

  return true;
});
