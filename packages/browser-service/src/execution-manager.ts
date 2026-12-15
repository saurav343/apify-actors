import { randomBytes } from 'node:crypto';
import type { ActorDefinition, Row } from '@linkedin-actors/core';
import { validateActorInput } from '@linkedin-actors/core';
import { definitions } from '../../backend/src/catalog.ts';
import {
  ACQUISITION_CONTRACT_VERSION,
  ContractValidationError,
  RightsViolationError,
  enforceUsageRights,
  processAcquisitionEnvelope,
  resolveServerUsageRights,
} from '../../acquisition-contract/src/index.ts';
import type {
  AcquisitionEnvelopeV1,
  AcquisitionProvenance,
  UsageRights,
} from '../../acquisition-contract/src/index.ts';
import type { ExtractionRecipe, FieldProvenance, VisualPickResult } from '../../browser-extractor/src/index.ts';
import { resolveTargetForActorInput, TargetResolutionError } from './target-resolver.ts';

export type JobState =
  | 'QUEUED'
  | 'DISPATCHED'
  | 'AWAITING_SITE_PERMISSION'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type BrowserExecutionMode = 'controlled_local_page' | 'synthetic_contract_smoke';

export interface BrowserJobError {
  code: string;
  message: string;
  stage: 'validation' | 'authorization' | 'extension' | 'permission' | 'contract' | 'session';
}

export interface JobProgress {
  phase: string;
  completed: number;
  total: number;
  percent: number;
  message: string;
}

export type TargetExecutionState = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface TargetExecutionRecord {
  index: number;
  targetUrl: string;
  state: TargetExecutionState;
  workerTabId?: number;
  durationMs?: number;
  error?: string;
}

export interface TabPoolStats {
  maxConcurrency: number;
  workerTabsCreated: number;
  workerTabsReused: number;
  activeTabsClosed: number;
}

export interface BrowserJobRecord {
  id: string;
  actorId: string;
  input: Row;
  executionMode: BrowserExecutionMode;
  maxConcurrency: number;
  targetUrl?: string;
  targetUrls?: string[];
  targets?: TargetExecutionRecord[];
  poolStats?: TabPoolStats;
  requiredOrigin?: string;
  sourceType: string;
  state: JobState;
  statusMessage: string;
  progress: JobProgress;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
  tabId?: number;
  contractVersion: typeof ACQUISITION_CONTRACT_VERSION;
  lastAckedSeq: number;
  bufferedSourceData: Record<string, Row[]>;
  fieldProvenance?: Record<string, FieldProvenance>;
  rows?: Row[];
  rowCount?: number;
  batchOutcome?: 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
  displayOnly?: boolean;
  usageRights?: UsageRights;
  provenance?: AcquisitionProvenance;
  envelope?: AcquisitionEnvelopeV1;
  error?: BrowserJobError;
}

export interface BrowserJobSummary {
  id: string;
  actorId: string;
  executionMode: BrowserExecutionMode;
  maxConcurrency: number;
  targetUrl?: string;
  targetUrls?: string[];
  targets?: TargetExecutionRecord[];
  poolStats?: TabPoolStats;
  requiredOrigin?: string;
  state: JobState;
  statusMessage: string;
  progress: JobProgress;
  createdAt: string;
  updatedAt: string;
  durationMs?: number;
  tabId?: number;
  contractVersion: typeof ACQUISITION_CONTRACT_VERSION;
  lastAckedSeq: number;
  fieldProvenance?: Record<string, FieldProvenance>;
  rowCount?: number;
  batchOutcome?: 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
  displayOnly?: boolean;
  usageRights?: UsageRights;
  provenance?: AcquisitionProvenance;
  rows?: Row[];
  error?: BrowserJobError;
}

export interface VisualPickSession {
  id: string;
  state: 'PENDING' | 'CLAIMED' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  targetUrl?: string;
  result?: VisualPickResult | null;
  error?: string;
  createdAt: string;
}

export class JobManagerError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'JobManagerError';
    this.status = status;
    this.code = code;
  }
}

const TERMINAL_STATES = new Set<JobState>(['COMPLETED', 'FAILED', 'CANCELLED']);

function originPatternFromUrl(url: string): string {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.hostname}/*`;
}

export class ExecutionManager {
  private readonly jobs = new Map<string, BrowserJobRecord>();
  private readonly visualPicks = new Map<string, VisualPickSession>();
  private readonly maxJobs: number;
  private readonly approvedLocalTestHosts: readonly string[];

  constructor(options?: { maxJobs?: number; approvedLocalTestHosts?: readonly string[] }) {
    this.maxJobs = options?.maxJobs ?? 100;
    this.approvedLocalTestHosts = options?.approvedLocalTestHosts ?? [];
  }

  private getDefinition(actorId: string): ActorDefinition {
    const def = definitions.get(actorId);
    if (!def) {
      throw new JobManagerError(404, 'ACTOR_NOT_FOUND', `Unknown Actor "${actorId}".`);
    }
    return def;
  }

  private trimOldJobs(): void {
    if (this.jobs.size < this.maxJobs) return;
    for (const [id, job] of this.jobs) {
      if (TERMINAL_STATES.has(job.state)) {
        this.jobs.delete(id);
        if (this.jobs.size < this.maxJobs) return;
      }
    }
  }

  enqueueJob(params: {
    actorId: string;
    input: unknown;
    executionMode?: BrowserExecutionMode;
    maxConcurrency?: number;
    targetUrl?: string;
    requiredOrigin?: string;
    serviceBaseUrl: string;
    recipes?: readonly ExtractionRecipe[];
    paired: boolean;
  }): BrowserJobRecord {
    if (!params.paired) {
      throw new JobManagerError(409, 'EXTENSION_NOT_PAIRED', 'Pair and connect the Chrome Browser Agent before running Browser Extension mode.');
    }
    const def = this.getDefinition(params.actorId);
    let validatedInput: Row;
    try {
      validatedInput = validateActorInput(def, params.input);
    } catch (error) {
      throw new JobManagerError(400, 'INVALID_INPUT', error instanceof Error ? error.message : 'Invalid Actor input.');
    }

    const mode: BrowserExecutionMode = params.executionMode ?? 'controlled_local_page';
    let resolvedTargetUrls: string[] = [];
    let resolvedRequiredOrigin = params.requiredOrigin?.trim();
    let sourceType = mode === 'synthetic_contract_smoke' ? 'synthetic_contract_smoke' : 'controlled_local_page';

    if (mode === 'synthetic_contract_smoke') {
      if (params.targetUrl) {
        const parsed = new URL(params.targetUrl);
        resolvedTargetUrls = [params.targetUrl];
        if (!resolvedRequiredOrigin) resolvedRequiredOrigin = `${parsed.protocol}//${parsed.hostname}/*`;
      }
    } else {
      try {
        const resolved = resolveTargetForActorInput({
          actorId: def.id,
          input: validatedInput,
          serviceBaseUrl: params.serviceBaseUrl,
          ...(params.targetUrl ? { explicitTargetUrl: params.targetUrl } : {}),
          approvedLocalTestHosts: this.approvedLocalTestHosts,
          ...(params.recipes ? { recipes: params.recipes } : {}),
        });
        resolvedTargetUrls = resolved.targetUrls;
        resolvedRequiredOrigin = resolvedRequiredOrigin || resolved.requiredOrigin;
        sourceType = resolved.sourceType;
      } catch (error) {
        if (error instanceof TargetResolutionError) {
          throw new JobManagerError(error.status, error.code, error.message);
        }
        throw error;
      }
    }

    const preflightUrl = resolvedTargetUrls[0] ?? params.targetUrl;
    const preflightRights = resolveServerUsageRights({
      sourceType,
      ...(preflightUrl ? { sourceUrl: preflightUrl } : {}),
      ...(mode === 'synthetic_contract_smoke' ? { synthetic: true } : {}),
      approvedLocalTestHosts: this.approvedLocalTestHosts,
    });
    if (!preflightRights.permittedSource) {
      throw new JobManagerError(403, 'SOURCE_NOT_AUTHORIZED', preflightRights.reason);
    }

    if (!resolvedRequiredOrigin && preflightUrl) {
      resolvedRequiredOrigin = originPatternFromUrl(preflightUrl);
    }

    this.trimOldJobs();
    const now = new Date().toISOString();
    const totalSteps = Math.max(1, resolvedTargetUrls.length);
    const boundedConcurrency = Math.min(4, Math.max(1, Math.trunc(params.maxConcurrency ?? 1)));
    const targets: TargetExecutionRecord[] = resolvedTargetUrls.map((targetUrl, index) => ({
      index,
      targetUrl,
      state: 'PENDING',
    }));
    const job: BrowserJobRecord = {
      id: `bjob_${randomBytes(8).toString('hex')}`,
      actorId: def.id,
      input: validatedInput,
      executionMode: mode,
      maxConcurrency: boundedConcurrency,
      ...(preflightUrl ? { targetUrl: preflightUrl } : {}),
      ...(resolvedTargetUrls.length ? { targetUrls: resolvedTargetUrls, targets } : {}),
      ...(resolvedRequiredOrigin ? { requiredOrigin: resolvedRequiredOrigin } : {}),
      sourceType,
      state: 'QUEUED',
      statusMessage: 'Queued for Browser Agent',
      progress: { phase: 'queued', completed: 0, total: totalSteps, percent: 0, message: 'Queued for Browser Agent' },
      createdAt: now,
      updatedAt: now,
      contractVersion: ACQUISITION_CONTRACT_VERSION,
      lastAckedSeq: 0,
      bufferedSourceData: {},
    };
    this.jobs.set(job.id, job);
    return job;
  }

  claimNextQueuedJob(): BrowserJobRecord | undefined {
    for (const job of this.jobs.values()) {
      if (job.state === 'QUEUED') {
        const now = new Date().toISOString();
        job.state = 'DISPATCHED';
        job.statusMessage = 'Dispatched to Chrome Browser Agent';
        job.progress = {
          phase: 'dispatched',
          completed: 0,
          total: job.targetUrls?.length || 1,
          percent: 5,
          message: job.statusMessage,
        };
        job.startedAt = now;
        job.updatedAt = now;
        return job;
      }
    }
    return undefined;
  }

  pauseJob(jobId: string): BrowserJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    if (TERMINAL_STATES.has(job.state)) {
      throw new JobManagerError(409, 'JOB_ALREADY_TERMINAL', `Browser job "${jobId}" is already ${job.state}.`);
    }
    job.state = 'PAUSED';
    job.updatedAt = new Date().toISOString();
    job.statusMessage = 'Paused by user';
    job.progress = { ...job.progress, phase: 'paused', message: job.statusMessage };
    return job;
  }

  resumeJob(jobId: string): BrowserJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    if (job.state !== 'PAUSED') {
      return job;
    }
    job.state = 'RUNNING';
    job.updatedAt = new Date().toISOString();
    job.statusMessage = 'Resuming browser extraction';
    job.progress = { ...job.progress, phase: 'running', message: job.statusMessage };
    return job;
  }

  private applyTargetUpdates(
    job: BrowserJobRecord,
    updates?: TargetExecutionRecord[],
    poolStats?: TabPoolStats,
  ): void {
    if (updates?.length && job.targets) {
      for (const upd of updates) {
        if (upd.index >= 0 && upd.index < job.targets.length) {
          job.targets[upd.index] = {
            index: upd.index,
            targetUrl: upd.targetUrl || job.targets[upd.index]!.targetUrl,
            state: upd.state,
            ...(upd.workerTabId !== undefined ? { workerTabId: upd.workerTabId } : {}),
            ...(upd.durationMs !== undefined ? { durationMs: upd.durationMs } : {}),
            ...(upd.error !== undefined ? { error: upd.error } : {}),
          };
        }
      }
    }
    if (poolStats) {
      job.poolStats = { ...poolStats };
    }
  }

  updateJobStatus(
    jobId: string,
    update: {
      state: 'AWAITING_SITE_PERMISSION' | 'RUNNING' | 'PAUSED' | 'FAILED';
      statusMessage?: string;
      requiredOrigin?: string;
      tabId?: number;
      progress?: Partial<JobProgress>;
      targetUpdates?: TargetExecutionRecord[];
      poolStats?: TabPoolStats;
      error?: BrowserJobError;
    },
  ): BrowserJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    if (TERMINAL_STATES.has(job.state)) {
      throw new JobManagerError(409, 'JOB_ALREADY_TERMINAL', `Browser job "${jobId}" is already ${job.state}.`);
    }
    const now = new Date().toISOString();
    this.applyTargetUpdates(job, update.targetUpdates, update.poolStats);
    if (job.state === 'PAUSED' && update.state === 'RUNNING') {
      // Keep PAUSED until user explicitly resumes
      job.updatedAt = now;
      if (update.tabId !== undefined) job.tabId = update.tabId;
      return job;
    }
    job.state = update.state;
    job.updatedAt = now;
    if (update.requiredOrigin) job.requiredOrigin = update.requiredOrigin;
    if (update.tabId !== undefined) job.tabId = update.tabId;

    if (update.state === 'AWAITING_SITE_PERMISSION') {
      job.statusMessage = update.statusMessage || `Click "Grant site permission" in extension popup for ${job.requiredOrigin ?? 'site'}`;
      job.progress = { ...job.progress, phase: 'permission', message: job.statusMessage };
    } else if (update.state === 'RUNNING') {
      job.statusMessage = update.statusMessage || 'Extracting page data in Chrome tab';
      if (update.progress) {
        const total = update.progress.total ?? job.progress.total;
        const completed = update.progress.completed ?? job.progress.completed;
        const percent = update.progress.percent ?? Math.min(95, Math.round((completed / Math.max(1, total)) * 90));
        job.progress = {
          phase: update.progress.phase ?? 'running',
          completed,
          total,
          percent,
          message: update.progress.message ?? job.statusMessage,
        };
      } else {
        job.progress = { ...job.progress, phase: 'running', message: job.statusMessage };
      }
    } else if (update.state === 'PAUSED') {
      job.statusMessage = update.statusMessage || 'Paused';
      job.progress = { ...job.progress, phase: 'paused', message: job.statusMessage };
    } else if (update.state === 'FAILED') {
      job.finishedAt = now;
      job.durationMs = job.startedAt ? Math.max(0, Date.parse(now) - Date.parse(job.startedAt)) : 0;
      job.error = update.error ?? {
        code: 'EXTENSION_EXECUTION_FAILED',
        message: update.statusMessage || 'Browser Agent failed to complete the job.',
        stage: 'extension',
      };
      job.statusMessage = job.error.message;
      job.progress = { ...job.progress, phase: 'failed', message: job.statusMessage };
    }
    return job;
  }

  /**
   * Acknowledged batch/chunk record transfer from Extension to Mode B.
   * Appends chunked collection rows deterministically and optionally finalizes the job.
   */
  appendTransferChunk(
    jobId: string,
    transfer: {
      transferSeq: number;
      partialSourceData?: Record<string, Row[]>;
      fieldProvenance?: Record<string, FieldProvenance>;
      progress?: Partial<JobProgress>;
      targetUpdates?: TargetExecutionRecord[];
      poolStats?: TabPoolStats;
      finalize?: boolean;
      sourceType?: string;
      provenance?: Omit<AcquisitionProvenance, 'policyId'>;
      clientClaimedRights?: Partial<UsageRights>;
    },
  ): { acked: true; transferSeq: number; bufferedCount: number; controlState: JobState; job: BrowserJobRecord } {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    this.applyTargetUpdates(job, transfer.targetUpdates, transfer.poolStats);
    if (job.state === 'CANCELLED') {
      return { acked: true, transferSeq: job.lastAckedSeq, bufferedCount: 0, controlState: job.state, job };
    }
    if (TERMINAL_STATES.has(job.state)) {
      throw new JobManagerError(409, 'JOB_ALREADY_TERMINAL', `Browser job "${jobId}" is already ${job.state}.`);
    }
    if (!Number.isInteger(transfer.transferSeq) || transfer.transferSeq < 1) {
      throw new JobManagerError(400, 'INVALID_TRANSFER_SEQ', 'transferSeq must be a positive integer.');
    }

    // Idempotent handling if same transferSeq retried after transient network hiccup
    if (transfer.transferSeq > job.lastAckedSeq) {
      if (transfer.partialSourceData) {
        for (const [col, list] of Object.entries(transfer.partialSourceData)) {
          if (!Array.isArray(list)) continue;
          const current = job.bufferedSourceData[col] ?? [];
          job.bufferedSourceData[col] = [...current, ...list];
        }
      }
      if (transfer.fieldProvenance) {
        job.fieldProvenance = { ...(job.fieldProvenance ?? {}), ...transfer.fieldProvenance };
      }
      job.lastAckedSeq = transfer.transferSeq;
    }

    const totalBuffered = Object.values(job.bufferedSourceData).reduce((acc, arr) => acc + arr.length, 0);
    if (transfer.progress) {
      const total = transfer.progress.total ?? job.progress.total;
      const completed = transfer.progress.completed ?? job.progress.completed;
      const percent = transfer.progress.percent ?? Math.min(95, Math.round((completed / Math.max(1, total)) * 90));
      job.progress = {
        phase: transfer.progress.phase ?? job.progress.phase,
        completed,
        total,
        percent,
        message: transfer.progress.message ?? `Transferred ${totalBuffered} record(s)`,
      };
    }
    job.updatedAt = new Date().toISOString();

    if (transfer.finalize) {
      const updated = this.completeJobWithResult(jobId, {
        sourceType: transfer.sourceType ?? job.sourceType,
        provenance: transfer.provenance ?? {
          sourceLabel: 'Browser Extension Controlled Extraction',
          ...(job.targetUrl ? { sourceUrl: job.targetUrl } : {}),
          capturedAt: new Date().toISOString(),
        },
        payload: { sourceData: job.bufferedSourceData },
        ...(transfer.clientClaimedRights ? { clientClaimedRights: transfer.clientClaimedRights } : {}),
      });
      return {
        acked: true,
        transferSeq: updated.lastAckedSeq,
        bufferedCount: totalBuffered,
        controlState: updated.state,
        job: updated,
      };
    }

    return {
      acked: true,
      transferSeq: job.lastAckedSeq,
      bufferedCount: totalBuffered,
      controlState: job.state,
      job,
    };
  }

  completeJobWithResult(
    jobId: string,
    submission: {
      sourceType: string;
      provenance: Omit<AcquisitionProvenance, 'policyId'>;
      payload: { sourceData?: Record<string, Row[]>; sourceHtml?: string; rawRecords?: Record<string, unknown>[] };
      fieldProvenance?: Record<string, FieldProvenance>;
      clientClaimedRights?: Partial<UsageRights>;
    },
  ): BrowserJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    if (TERMINAL_STATES.has(job.state)) {
      throw new JobManagerError(409, 'JOB_ALREADY_TERMINAL', `Browser job "${jobId}" is already ${job.state}.`);
    }
    if (job.state === 'QUEUED') {
      throw new JobManagerError(409, 'JOB_NOT_DISPATCHED', 'Job must be claimed by the extension before submitting results.');
    }

    const def = this.getDefinition(job.actorId);
    const now = new Date().toISOString();
    if (submission.fieldProvenance) {
      job.fieldProvenance = { ...(job.fieldProvenance ?? {}), ...submission.fieldProvenance };
    }

    try {
      const handoff = processAcquisitionEnvelope(
        def,
        job.input,
        {
          requestId: job.id,
          actorId: job.actorId,
          mode: 'browser_extension',
          sourceType: submission.sourceType,
          acquiredAt: now,
          provenance: {
            ...submission.provenance,
            ...(job.executionMode === 'synthetic_contract_smoke' ? { synthetic: true } : {}),
            ...(job.tabId !== undefined && submission.provenance.tabId === undefined ? { tabId: job.tabId } : {}),
          },
          payload: submission.payload,
          ...(submission.clientClaimedRights ? { clientClaimedRights: submission.clientClaimedRights } : {}),
          policyOptions: {
            approvedLocalTestHosts: this.approvedLocalTestHosts,
          },
        },
        'display',
      );

      const rows: Row[] = handoff.processing.rows.map((row: Row): Row => ({
        ...row,
        source_provenance: {
          ...handoff.envelope.provenance,
          mode: 'browser_extension',
          contractVersion: handoff.envelope.contractVersion,
          ...(job.fieldProvenance ? { fields: job.fieldProvenance } : {}),
        },
      }));

      // Compute honest record counts and batch status across summary actors (05) and per-row actors (06).
      let effectiveCount = rows.length;
      let failedItemsCount = 0;
      let batchOutcome: 'SUCCEEDED' | 'PARTIAL' | 'FAILED' = 'SUCCEEDED';
      if (job.actorId === '05-profile-batch' && rows[0]) {
        const processed = typeof rows[0]['totalProcessed'] === 'number' ? rows[0]['totalProcessed'] : 0;
        const failed = typeof rows[0]['totalFailed'] === 'number' ? rows[0]['totalFailed'] : 0;
        effectiveCount = processed;
        failedItemsCount = failed;
        if (processed === 0 && failed > 0) batchOutcome = 'FAILED';
        else if (processed > 0 && failed > 0) batchOutcome = 'PARTIAL';
      } else if (job.actorId === '06-profile-full-sections') {
        const failed = rows.filter(r => Object.hasOwn(r, 'error')).length;
        const processed = rows.length - failed;
        effectiveCount = processed;
        failedItemsCount = failed;
        if (processed === 0 && failed > 0) batchOutcome = 'FAILED';
        else if (processed > 0 && failed > 0) batchOutcome = 'PARTIAL';
      }

      job.finishedAt = now;
      job.updatedAt = now;
      job.durationMs = job.startedAt ? Math.max(0, Date.parse(now) - Date.parse(job.startedAt)) : 0;
      job.envelope = handoff.envelope;
      job.usageRights = handoff.envelope.usageRights;
      job.provenance = handoff.envelope.provenance;
      job.displayOnly = handoff.displayOnly;
      job.rows = rows;
      job.rowCount = effectiveCount;
      job.batchOutcome = batchOutcome;

      if (batchOutcome === 'FAILED') {
        job.state = 'FAILED';
        job.statusMessage = `All requested items failed (0 processed, ${failedItemsCount || rows.length} failed).`;
        job.error = { code: 'ALL_ITEMS_FAILED', message: job.statusMessage, stage: 'contract' };
        job.progress = {
          phase: 'failed',
          completed: job.targetUrls?.length || 1,
          total: job.targetUrls?.length || 1,
          percent: 100,
          message: job.statusMessage,
        };
        return job;
      }

      job.state = 'COMPLETED';
      if (handoff.envelope.provenance.synthetic) {
        job.statusMessage = `Synthetic contract smoke completed (${effectiveCount} rows, not live LinkedIn data)`;
      } else if (batchOutcome === 'PARTIAL') {
        job.statusMessage = `Partial: extracted ${effectiveCount} record(s) (${failedItemsCount} failed)`;
      } else {
        job.statusMessage = `Extracted ${effectiveCount} record(s) from authorized browser page`;
      }
      job.progress = {
        phase: 'completed',
        completed: job.targetUrls?.length || 1,
        total: job.targetUrls?.length || 1,
        percent: 100,
        message: job.statusMessage,
      };
      return job;
    } catch (error) {
      job.state = 'FAILED';
      job.finishedAt = now;
      job.updatedAt = now;
      job.durationMs = job.startedAt ? Math.max(0, Date.parse(now) - Date.parse(job.startedAt)) : 0;
      if (error instanceof RightsViolationError) {
        job.error = { code: error.code, message: error.message, stage: 'authorization' };
      } else if (error instanceof ContractValidationError) {
        job.error = { code: error.code, message: error.message, stage: 'contract' };
      } else {
        job.error = {
          code: 'PROCESSING_FAILED',
          message: error instanceof Error ? error.message : 'Processing failed.',
          stage: 'contract',
        };
      }
      job.statusMessage = job.error.message;
      job.progress = { ...job.progress, phase: 'failed', message: job.statusMessage };
      return job;
    }
  }

  cancelJob(jobId: string): BrowserJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    if (TERMINAL_STATES.has(job.state)) return job;
    const now = new Date().toISOString();
    job.state = 'CANCELLED';
    if (job.targets) {
      for (const target of job.targets) {
        if (target.state === 'PENDING' || target.state === 'RUNNING') {
          target.state = 'CANCELLED';
        }
      }
    }
    job.finishedAt = now;
    job.updatedAt = now;
    job.durationMs = job.startedAt ? Math.max(0, Date.parse(now) - Date.parse(job.startedAt)) : 0;
    job.statusMessage = 'Cancelled by user';
    job.progress = { ...job.progress, phase: 'cancelled', message: job.statusMessage };
    return job;
  }

  failActiveJobsOnRevocation(): number {
    const now = new Date().toISOString();
    let count = 0;
    for (const job of this.jobs.values()) {
      if (!TERMINAL_STATES.has(job.state)) {
        job.state = 'FAILED';
        job.finishedAt = now;
        job.updatedAt = now;
        job.error = {
          code: 'SESSION_REVOKED',
          message: 'Extension pairing session was revoked before job completion.',
          stage: 'session',
        };
        job.statusMessage = job.error.message;
        job.progress = { ...job.progress, phase: 'failed', message: job.statusMessage };
        count++;
      }
    }
    return count;
  }

  getJob(jobId: string): BrowserJobRecord | undefined {
    return this.jobs.get(jobId);
  }

  requireExportableJob(jobId: string): BrowserJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new JobManagerError(404, 'JOB_NOT_FOUND', `Unknown browser job "${jobId}".`);
    if (job.state !== 'COMPLETED' || !job.envelope || !job.rows) {
      throw new JobManagerError(409, 'JOB_NOT_COMPLETED', 'Only completed browser jobs can be exported.');
    }
    try {
      enforceUsageRights(job.envelope.usageRights, 'export');
    } catch (error) {
      throw new JobManagerError(
        403,
        'EXPORT_NOT_PERMITTED',
        error instanceof Error ? error.message : 'Export is forbidden by backend usage rights.',
      );
    }
    return job;
  }

  requestVisualPick(targetUrl?: string): VisualPickSession {
    const pick: VisualPickSession = {
      id: `vpick_${randomBytes(6).toString('hex')}`,
      state: 'PENDING',
      ...(targetUrl ? { targetUrl } : {}),
      createdAt: new Date().toISOString(),
    };
    this.visualPicks.set(pick.id, pick);
    return pick;
  }

  claimPendingVisualPick(): VisualPickSession | undefined {
    for (const pick of this.visualPicks.values()) {
      if (pick.state === 'PENDING') {
        pick.state = 'CLAIMED';
        return pick;
      }
    }
    return undefined;
  }

  completeVisualPick(pickId: string, result: VisualPickResult | null, error?: string): VisualPickSession {
    const pick = this.visualPicks.get(pickId);
    if (!pick) throw new JobManagerError(404, 'VISUAL_PICK_NOT_FOUND', 'Unknown visual pick request.');
    if (error) {
      pick.state = 'FAILED';
      pick.error = error;
    } else if (result === null) {
      pick.state = 'CANCELLED';
      pick.result = null;
    } else {
      pick.state = 'COMPLETED';
      pick.result = result;
    }
    return pick;
  }

  getVisualPick(pickId: string): VisualPickSession | undefined {
    return this.visualPicks.get(pickId);
  }

  summary(job: BrowserJobRecord): BrowserJobSummary {
    return {
      id: job.id,
      actorId: job.actorId,
      executionMode: job.executionMode,
      maxConcurrency: job.maxConcurrency,
      ...(job.targetUrl ? { targetUrl: job.targetUrl } : {}),
      ...(job.targetUrls?.length ? { targetUrls: job.targetUrls } : {}),
      ...(job.targets?.length ? { targets: job.targets } : {}),
      ...(job.poolStats ? { poolStats: job.poolStats } : {}),
      ...(job.requiredOrigin ? { requiredOrigin: job.requiredOrigin } : {}),
      state: job.state,
      statusMessage: job.statusMessage,
      progress: job.progress,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      ...(job.durationMs !== undefined ? { durationMs: job.durationMs } : {}),
      ...(job.tabId !== undefined ? { tabId: job.tabId } : {}),
      contractVersion: job.contractVersion,
      lastAckedSeq: job.lastAckedSeq,
      ...(job.fieldProvenance ? { fieldProvenance: job.fieldProvenance } : {}),
      ...(job.rowCount !== undefined ? { rowCount: job.rowCount } : {}),
      ...(job.batchOutcome ? { batchOutcome: job.batchOutcome } : {}),
      ...(job.displayOnly !== undefined ? { displayOnly: job.displayOnly } : {}),
      ...(job.usageRights ? { usageRights: job.usageRights } : {}),
      ...(job.provenance ? { provenance: job.provenance } : {}),
      ...(job.rows ? { rows: job.rows } : {}),
      ...(job.error ? { error: job.error } : {}),
    };
  }

  activeCount(): number {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (!TERMINAL_STATES.has(job.state)) count++;
    }
    return count;
  }

  currentSummary(): BrowserJobSummary | undefined {
    const list = [...this.jobs.values()];
    for (let i = list.length - 1; i >= 0; i--) {
      const job = list[i]!;
      if (!TERMINAL_STATES.has(job.state)) return this.summary(job);
    }
    const latest = list.at(-1);
    return latest ? this.summary(latest) : undefined;
  }
}
