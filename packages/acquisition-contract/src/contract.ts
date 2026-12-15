import { Ajv } from 'ajv';
import type { SourceData } from '@linkedin-actors/core';
import type { UsageRights } from './rights.ts';

export const ACQUISITION_CONTRACT_VERSION = '1.0.0' as const;

export type AcquisitionMode = 'direct' | 'browser_extension';

export interface AcquisitionProvenance {
  sourceLabel: string;
  sourceUrl?: string;
  tabId?: number;
  frameOrigin?: string;
  synthetic?: boolean;
  capturedAt: string;
  policyId: string;
  notes?: string;
}

export interface AcquisitionEnvelopeV1 {
  contractVersion: typeof ACQUISITION_CONTRACT_VERSION;
  requestId: string;
  actorId: string;
  mode: AcquisitionMode;
  sourceType: string;
  acquiredAt: string;
  provenance: AcquisitionProvenance;
  usageRights: UsageRights;
  payload: {
    sourceData?: SourceData;
    sourceHtml?: string;
    rawRecords?: Record<string, unknown>[];
  };
}

export class ContractValidationError extends Error {
  readonly code = 'CONTRACT_VALIDATION_FAILED';
  readonly details: string[];

  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'ContractValidationError';
    this.details = details;
  }
}

const ajv = new Ajv({ allErrors: true, strict: false });

const collectionKeys = ['profiles', 'companies', 'posts', 'jobs', 'employees', 'reactions', 'comments', 'reshares'];
const sourceDataProperties = Object.fromEntries(collectionKeys.map(key => [key, { type: 'array', items: { type: 'object' } }]));

const envelopeSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['contractVersion', 'requestId', 'actorId', 'mode', 'sourceType', 'acquiredAt', 'provenance', 'usageRights', 'payload'],
  properties: {
    contractVersion: { const: ACQUISITION_CONTRACT_VERSION },
    requestId: { type: 'string', minLength: 1, maxLength: 128 },
    actorId: { type: 'string', pattern: '^[a-z0-9-]+$' },
    mode: { enum: ['direct', 'browser_extension'] },
    sourceType: { type: 'string', minLength: 1, maxLength: 80 },
    acquiredAt: { type: 'string', minLength: 10, maxLength: 64 },
    provenance: {
      type: 'object',
      additionalProperties: false,
      required: ['sourceLabel', 'capturedAt', 'policyId'],
      properties: {
        sourceLabel: { type: 'string', minLength: 1, maxLength: 160 },
        sourceUrl: { type: 'string', minLength: 1, maxLength: 2048 },
        tabId: { type: 'integer', minimum: 0 },
        frameOrigin: { type: 'string', minLength: 1, maxLength: 256 },
        synthetic: { type: 'boolean' },
        capturedAt: { type: 'string', minLength: 10, maxLength: 64 },
        policyId: { type: 'string', minLength: 1, maxLength: 80 },
        notes: { type: 'string', minLength: 1, maxLength: 500 },
      },
    },
    usageRights: {
      type: 'object',
      additionalProperties: false,
      required: ['permittedSource', 'display', 'retain', 'export', 'retentionClass', 'policyId', 'reason', 'resolvedBy'],
      properties: {
        permittedSource: { type: 'boolean' },
        display: { type: 'boolean' },
        retain: { type: 'boolean' },
        export: { type: 'boolean' },
        retentionClass: { enum: ['blocked', 'ephemeral_display_only', 'standard_session'] },
        policyId: { type: 'string', minLength: 1, maxLength: 80 },
        reason: { type: 'string', minLength: 1, maxLength: 400 },
        resolvedBy: { const: 'backend_policy' },
      },
    },
    payload: {
      type: 'object',
      additionalProperties: false,
      properties: {
        sourceData: {
          type: 'object',
          additionalProperties: false,
          properties: sourceDataProperties,
        },
        sourceHtml: { type: 'string', maxLength: 1048576 },
        rawRecords: { type: 'array', items: { type: 'object' } },
      },
    },
  },
} as const;

const validateSchema = ajv.compile(envelopeSchema);

export function validateAcquisitionEnvelope(raw: unknown): AcquisitionEnvelopeV1 {
  const valid = validateSchema(raw);
  if (!valid) {
    const details = (validateSchema.errors ?? []).map(err => `${err.instancePath || '/'} ${err.message ?? 'invalid'}`);
    throw new ContractValidationError(`Invalid AcquisitionEnvelopeV1: ${details.join('; ')}`, details);
  }
  const envelope = raw as AcquisitionEnvelopeV1;
  if (envelope.provenance.sourceUrl) {
    let parsed: URL;
    try {
      parsed = new URL(envelope.provenance.sourceUrl);
    } catch {
      throw new ContractValidationError(`Invalid provenance.sourceUrl "${envelope.provenance.sourceUrl}".`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ContractValidationError(`Forbidden provenance.sourceUrl protocol "${parsed.protocol}".`);
    }
  }
  return envelope;
}
