export const DEFAULT_SERVICE_URL = 'http://127.0.0.1:8788';
export const DEFAULT_STUDIO_URL = 'http://127.0.0.1:8787';

export type JobState =
  | 'QUEUED'
  | 'DISPATCHED'
  | 'AWAITING_SITE_PERMISSION'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface ExtensionJobSummary {
  id: string;
  actorId: string;
  executionMode: 'synthetic_contract_smoke' | 'controlled_local_page';
  targetUrl?: string;
  targetUrls?: string[];
  requiredOrigin?: string;
  state: JobState;
  statusMessage: string;
  progress?: {
    phase: string;
    completed: number;
    total: number;
    percent: number;
    message: string;
  };
  tabId?: number;
  updatedAt: string;
}

export interface AgentStateSnapshot {
  serviceUrl: string;
  studioUrl: string;
  paired: boolean;
  connected: boolean;
  serviceReachable: boolean;
  extensionId: string;
  sessionId?: string;
  pairedAt?: string;
  lastHeartbeatAt?: string;
  lastError?: string;
  currentJob?: ExtensionJobSummary;
  grantedOrigins: string[];
}

export type PopupToBackgroundMessage =
  | { type: 'agent:get_state' }
  | { type: 'agent:pair'; code: string; serviceUrl?: string; studioUrl?: string }
  | { type: 'agent:disconnect' }
  | { type: 'agent:update_settings'; serviceUrl: string; studioUrl: string }
  | { type: 'agent:ping' }
  | { type: 'agent:permission_result'; jobId: string; origin: string; granted: boolean };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeBaseUrl(raw: string, fallback: string): string {
  const trimmed = raw.trim().replace(/\/+$/u, '');
  if (!trimmed) return fallback;
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' || (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost')) {
    throw new Error('Only local loopback http://127.0.0.1 or http://localhost URLs are permitted.');
  }
  return `${parsed.protocol}//${parsed.host}`;
}

export function isValidExtensionMessage(raw: unknown): raw is PopupToBackgroundMessage {
  if (!isRecord(raw) || typeof raw['type'] !== 'string') return false;
  switch (raw['type']) {
    case 'agent:get_state':
    case 'agent:disconnect':
    case 'agent:ping':
      return true;
    case 'agent:pair':
      return typeof raw['code'] === 'string' && raw['code'].trim().length > 0;
    case 'agent:update_settings':
      return typeof raw['serviceUrl'] === 'string' && typeof raw['studioUrl'] === 'string';
    case 'agent:permission_result':
      return (
        typeof raw['jobId'] === 'string' &&
        typeof raw['origin'] === 'string' &&
        typeof raw['granted'] === 'boolean'
      );
    default:
      return false;
  }
}
