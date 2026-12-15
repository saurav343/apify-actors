import { execute } from '@linkedin-actors/core';
import type { ActorDefinition, SourceData } from '@linkedin-actors/core';
import {
  ACQUISITION_CONTRACT_VERSION,
  ContractValidationError,
  validateAcquisitionEnvelope,
} from './contract.ts';
import type { AcquisitionEnvelopeV1, AcquisitionMode, AcquisitionProvenance } from './contract.ts';
import {
  enforceUsageRights,
  resolveServerUsageRights,
} from './rights.ts';
import type { RightsEvaluationInput, UsageRights } from './rights.ts';

export interface HandoffInput {
  requestId: string;
  actorId: string;
  mode: AcquisitionMode;
  sourceType: string;
  acquiredAt?: string;
  provenance: Omit<AcquisitionProvenance, 'policyId'> & { policyId?: string };
  payload: {
    sourceData?: SourceData;
    sourceHtml?: string;
    rawRecords?: Record<string, unknown>[];
  };
  /**
   * Client-supplied hints are ignored when resolving authoritative usageRights.
   * Only server-owned policyOptions may authorize restricted sources.
   */
  clientClaimedRights?: Partial<UsageRights>;
  policyOptions?: Omit<RightsEvaluationInput, 'sourceType' | 'sourceUrl' | 'synthetic'>;
}

export interface HandoffResult {
  envelope: AcquisitionEnvelopeV1;
  processing: ReturnType<typeof execute>;
  displayOnly: boolean;
}

function resolveAuthoritativeSourceLabel(input: HandoffInput, rights: UsageRights): string {
  if (input.provenance.synthetic) {
    return 'Developer Diagnostic Synthetic Smoke (Not Live Data)';
  }
  let host: string | undefined;
  if (input.provenance.sourceUrl) {
    try {
      host = new URL(input.provenance.sourceUrl).hostname.toLowerCase();
    } catch {
      host = undefined;
    }
  }
  if (rights.policyId.startsWith('permitted_external_public_') || input.sourceType === 'permitted_external_public_page') {
    if (host === 'www.wikidata.org') return 'Wikidata Public Entity (www.wikidata.org · CC0)';
    return host ? `Permitted Public Website (${host})` : 'Permitted Public Browser Page';
  }
  if (input.sourceType === 'browser_recipe_extraction') {
    return 'Browser Extension Custom Recipe';
  }
  if (input.sourceType === 'controlled_local_page' || rights.policyId === 'local_controlled_test') {
    return 'Browser Extension Controlled Sandbox';
  }
  return input.provenance.sourceLabel || input.sourceType;
}

/**
 * Re-computes authoritative usageRights on the backend regardless of any client flags,
 * validates the v1.0 acquisition contract, enforces display/retention/export rights,
 * and hands sanitized payload into the Common Data Processing Engine (@linkedin-actors/core).
 */
export function buildAuthorizedEnvelope(input: HandoffInput): AcquisitionEnvelopeV1 {
  const authoritativeRights = resolveServerUsageRights({
    sourceType: input.sourceType,
    ...(input.provenance.sourceUrl ? { sourceUrl: input.provenance.sourceUrl } : {}),
    ...(input.provenance.synthetic !== undefined ? { synthetic: input.provenance.synthetic } : {}),
    ...input.policyOptions,
  });

  const now = input.acquiredAt ?? new Date().toISOString();
  const resolvedSourceLabel = resolveAuthoritativeSourceLabel(input, authoritativeRights);
  const candidate: AcquisitionEnvelopeV1 = {
    contractVersion: ACQUISITION_CONTRACT_VERSION,
    requestId: input.requestId,
    actorId: input.actorId,
    mode: input.mode,
    sourceType: input.sourceType,
    acquiredAt: now,
    provenance: {
      sourceLabel: resolvedSourceLabel,
      ...(input.provenance.sourceUrl ? { sourceUrl: input.provenance.sourceUrl } : {}),
      ...(input.provenance.tabId !== undefined ? { tabId: input.provenance.tabId } : {}),
      ...(input.provenance.frameOrigin ? { frameOrigin: input.provenance.frameOrigin } : {}),
      ...(input.provenance.synthetic !== undefined ? { synthetic: input.provenance.synthetic } : {}),
      capturedAt: input.provenance.capturedAt,
      policyId: authoritativeRights.policyId,
      ...(input.provenance.notes ? { notes: input.provenance.notes } : {}),
    },
    usageRights: authoritativeRights,
    payload: input.payload,
  };

  return validateAcquisitionEnvelope(candidate);
}

export function processAcquisitionEnvelope(
  definition: ActorDefinition,
  actorInput: Record<string, unknown>,
  handoff: HandoffInput,
  requestedAction: 'display' | 'retain' | 'export' = 'display',
): HandoffResult {
  if (handoff.actorId !== definition.id) {
    throw new ContractValidationError(`Envelope actorId "${handoff.actorId}" does not match Actor "${definition.id}".`);
  }
  const envelope = buildAuthorizedEnvelope(handoff);
  enforceUsageRights(envelope.usageRights, requestedAction);

  const actorPayload: Record<string, unknown> = { ...actorInput };
  if (envelope.payload.sourceData) actorPayload['sourceData'] = envelope.payload.sourceData;
  if (envelope.payload.sourceHtml) actorPayload['sourceHtml'] = envelope.payload.sourceHtml;

  const processing = execute(definition, actorPayload);
  return {
    envelope,
    processing,
    displayOnly: !envelope.usageRights.export,
  };
}

/**
 * Wraps Mode A direct acquisition inputs through the standardized v1.0 acquisition contract
 * and executes via the shared Common Data Processing Engine (@linkedin-actors/core).
 */
export function executeDirectViaContract(
  definition: ActorDefinition,
  actorInput: unknown,
  options: {
    requestId: string;
    sourceType?: string;
    sourceLabel?: string;
    sourceUrl?: string;
    publisherDisplayOnly?: boolean;
    requestedAction?: 'display' | 'retain' | 'export';
  },
): { result: ReturnType<typeof execute>; envelope?: AcquisitionEnvelopeV1 } {
  const result = execute(definition, actorInput);
  const inputRecord = isRecordLike(actorInput) ? actorInput : {};
  const sourceType = options.sourceType ?? result.source;
  const envelope = buildAuthorizedEnvelope({
    requestId: options.requestId,
    actorId: definition.id,
    mode: 'direct',
    sourceType,
    provenance: {
      sourceLabel: options.sourceLabel ?? sourceType,
      ...(options.sourceUrl ? { sourceUrl: options.sourceUrl } : {}),
      capturedAt: new Date().toISOString(),
    },
    payload: {
      ...(isRecordLike(inputRecord['sourceData']) ? { sourceData: inputRecord['sourceData'] as SourceData } : {}),
      ...(typeof inputRecord['sourceHtml'] === 'string' ? { sourceHtml: inputRecord['sourceHtml'] } : {}),
    },
    policyOptions: {
      ...(options.publisherDisplayOnly !== undefined ? { publisherDisplayOnly: options.publisherDisplayOnly } : {}),
    },
  });
  enforceUsageRights(envelope.usageRights, options.requestedAction ?? 'display');
  return { result, envelope };
}

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
