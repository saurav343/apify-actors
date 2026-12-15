import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EXTENSION_ID_PATTERN = /^[a-z]{32}$/u;
const HEX_TOKEN_PATTERN = /^[a-f0-9]{64}$/u;

export interface ExtensionCapabilities {
  manifestVersion: number;
  tabsTracking: boolean;
  runtimePermissions: boolean;
  syntheticHandoffSmoke: boolean;
}

export interface TrackedTabSummary {
  tabId: number;
  urlOrigin?: string;
  jobId?: string;
  active: boolean;
}

export interface PairingSessionPublic {
  paired: boolean;
  connected: boolean;
  sessionId?: string;
  extensionId?: string;
  browser?: string;
  extensionVersion?: string;
  pairedAt?: string;
  lastHeartbeatAt?: string;
  capabilities?: ExtensionCapabilities;
  trackedTabs: TrackedTabSummary[];
  revokedAt?: string;
}

interface StoredCode {
  code: string;
  expiresAtMs: number;
}

interface StoredSession {
  sessionId: string;
  extensionId: string;
  tokenHash: Buffer;
  browser: string;
  extensionVersion: string;
  pairedAt: string;
  lastHeartbeatAtMs: number;
  capabilities: ExtensionCapabilities;
  trackedTabs: TrackedTabSummary[];
  revokedAt?: string;
}

export class PairingError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'PairingError';
    this.status = status;
    this.code = code;
  }
}

function sha256Buffer(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export class PairingManager {
  private pendingCode: StoredCode | undefined;
  private activeSession: StoredSession | undefined;
  private lastRevokedAt: string | undefined;
  private readonly codeTtlMs: number;
  private readonly heartbeatTtlMs: number;
  private readonly now: () => number;

  constructor(options?: { codeTtlMs?: number; heartbeatTtlMs?: number; now?: () => number }) {
    this.codeTtlMs = options?.codeTtlMs ?? 5 * 60 * 1000;
    this.heartbeatTtlMs = options?.heartbeatTtlMs ?? 75 * 1000;
    this.now = options?.now ?? (() => Date.now());
  }

  createPairingCode(): { code: string; expiresAt: string } {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += PAIRING_ALPHABET[randomInt(0, PAIRING_ALPHABET.length)]!;
    }
    const expiresAtMs = this.now() + this.codeTtlMs;
    this.pendingCode = { code, expiresAtMs };
    return { code, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  completePairing(input: {
    code: string;
    extensionId: string;
    browser?: string;
    extensionVersion?: string;
    capabilities?: Partial<ExtensionCapabilities>;
  }): {
    sessionId: string;
    token: string;
    extensionId: string;
    pairedAt: string;
  } {
    const submitted = input.code.trim().toUpperCase();
    const extensionId = input.extensionId.trim();
    if (!EXTENSION_ID_PATTERN.test(extensionId)) {
      throw new PairingError(400, 'INVALID_EXTENSION_ID', 'Extension identifier must be a valid 32-character Chrome extension ID.');
    }
    if (!this.pendingCode) {
      throw new PairingError(401, 'PAIRING_CODE_MISSING', 'Generate a pairing code in Actor Studio before pairing.');
    }
    if (this.now() > this.pendingCode.expiresAtMs) {
      this.pendingCode = undefined;
      throw new PairingError(401, 'PAIRING_CODE_EXPIRED', 'The pairing code has expired. Generate a new code in Actor Studio.');
    }
    const expectedBuf = Buffer.from(this.pendingCode.code, 'utf8');
    const submittedBuf = Buffer.from(submitted, 'utf8');
    if (expectedBuf.length !== submittedBuf.length || !timingSafeEqual(expectedBuf, submittedBuf)) {
      throw new PairingError(401, 'PAIRING_CODE_INVALID', 'The submitted pairing code is invalid.');
    }

    // Single-use code consumed immediately.
    this.pendingCode = undefined;
    const rawToken = randomBytes(32).toString('hex');
    const nowMs = this.now();
    const pairedAt = new Date(nowMs).toISOString();
    const sessionId = `sess_${randomBytes(8).toString('hex')}`;

    this.activeSession = {
      sessionId,
      extensionId,
      tokenHash: sha256Buffer(rawToken),
      browser: input.browser?.trim() || 'Chrome',
      extensionVersion: input.extensionVersion?.trim() || '0.1.0',
      pairedAt,
      lastHeartbeatAtMs: nowMs,
      capabilities: {
        manifestVersion: input.capabilities?.manifestVersion ?? 3,
        tabsTracking: input.capabilities?.tabsTracking ?? true,
        runtimePermissions: input.capabilities?.runtimePermissions ?? true,
        syntheticHandoffSmoke: input.capabilities?.syntheticHandoffSmoke ?? true,
      },
      trackedTabs: [],
    };
    this.lastRevokedAt = undefined;

    return {
      sessionId,
      token: rawToken,
      extensionId,
      pairedAt,
    };
  }

  authenticateExtension(authorizationHeader: string | undefined, originHeader?: string): {
    sessionId: string;
    extensionId: string;
  } {
    if (!this.activeSession || this.activeSession.revokedAt) {
      throw new PairingError(401, 'SESSION_NOT_PAIRED', 'No active extension pairing session. Pair the extension from Actor Studio.');
    }
    const match = /^Bearer\s+(\S+)$/iu.exec(authorizationHeader ?? '');
    const token = match?.[1] ?? '';
    if (!HEX_TOKEN_PATTERN.test(token)) {
      throw new PairingError(401, 'INVALID_BEARER_TOKEN', 'A valid Bearer extension session token is required.');
    }
    const presentedHash = sha256Buffer(token);
    if (!timingSafeEqual(presentedHash, this.activeSession.tokenHash)) {
      throw new PairingError(401, 'INVALID_BEARER_TOKEN', 'Extension session token was rejected or has been revoked.');
    }
    if (originHeader && originHeader.startsWith('chrome-extension://')) {
      const originExtId = originHeader.slice('chrome-extension://'.length).split('/')[0];
      if (originExtId !== this.activeSession.extensionId) {
        throw new PairingError(403, 'EXTENSION_ORIGIN_MISMATCH', 'Origin extension ID does not match the paired session.');
      }
    }
    return {
      sessionId: this.activeSession.sessionId,
      extensionId: this.activeSession.extensionId,
    };
  }

  recordHeartbeat(
    sessionId: string,
    payload: { capabilities?: Partial<ExtensionCapabilities>; trackedTabs?: TrackedTabSummary[] },
  ): PairingSessionPublic {
    if (!this.activeSession || this.activeSession.sessionId !== sessionId || this.activeSession.revokedAt) {
      throw new PairingError(401, 'SESSION_REVOKED', 'Extension pairing session is no longer active.');
    }
    this.activeSession.lastHeartbeatAtMs = this.now();
    if (payload.capabilities) {
      this.activeSession.capabilities = {
        ...this.activeSession.capabilities,
        ...payload.capabilities,
      };
    }
    if (payload.trackedTabs) {
      this.activeSession.trackedTabs = payload.trackedTabs.slice(0, 50);
    }
    return this.status();
  }

  revoke(): { revoked: boolean; sessionId?: string; revokedAt?: string } {
    if (!this.activeSession) {
      return { revoked: false };
    }
    const sessionId = this.activeSession.sessionId;
    const revokedAt = new Date(this.now()).toISOString();
    this.activeSession.revokedAt = revokedAt;
    this.activeSession.tokenHash.fill(0);
    this.activeSession.trackedTabs = [];
    this.lastRevokedAt = revokedAt;
    this.activeSession = undefined;
    return { revoked: true, sessionId, revokedAt };
  }

  status(): PairingSessionPublic {
    if (!this.activeSession) {
      return {
        paired: false,
        connected: false,
        trackedTabs: [],
        ...(this.lastRevokedAt ? { revokedAt: this.lastRevokedAt } : {}),
      };
    }
    const ageMs = this.now() - this.activeSession.lastHeartbeatAtMs;
    const connected = ageMs <= this.heartbeatTtlMs;
    return {
      paired: true,
      connected,
      sessionId: this.activeSession.sessionId,
      extensionId: this.activeSession.extensionId,
      browser: this.activeSession.browser,
      extensionVersion: this.activeSession.extensionVersion,
      pairedAt: this.activeSession.pairedAt,
      lastHeartbeatAt: new Date(this.activeSession.lastHeartbeatAtMs).toISOString(),
      capabilities: this.activeSession.capabilities,
      trackedTabs: this.activeSession.trackedTabs,
    };
  }

  hasActiveCode(): boolean {
    if (!this.pendingCode) return false;
    if (this.now() > this.pendingCode.expiresAtMs) {
      this.pendingCode = undefined;
      return false;
    }
    return true;
  }
}

export class StudioSessionStore {
  private readonly tokens = new Map<string, { id: string; tokenHash: Buffer; createdAt: string }>();
  private readonly maxSessions: number;

  constructor(maxSessions = 16) {
    this.maxSessions = maxSessions;
  }

  issueSession(): { sessionId: string; studioToken: string; createdAt: string } {
    if (this.tokens.size >= this.maxSessions) {
      const oldestKey = this.tokens.keys().next().value;
      if (oldestKey) this.tokens.delete(oldestKey);
    }
    const studioToken = randomBytes(32).toString('hex');
    const sessionId = `studio_${randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();
    this.tokens.set(sessionId, {
      id: sessionId,
      tokenHash: sha256Buffer(studioToken),
      createdAt,
    });
    return { sessionId, studioToken, createdAt };
  }

  authenticateStudio(tokenHeader: string | string[] | undefined): { sessionId: string } {
    const raw = Array.isArray(tokenHeader) ? tokenHeader[0] : tokenHeader;
    const token = raw?.trim() ?? '';
    if (!HEX_TOKEN_PATTERN.test(token)) {
      throw new PairingError(401, 'STUDIO_AUTH_REQUIRED', 'Missing or malformed X-Studio-Token for Studio control endpoint.');
    }
    const presentedHash = sha256Buffer(token);
    for (const entry of this.tokens.values()) {
      if (timingSafeEqual(presentedHash, entry.tokenHash)) {
        return { sessionId: entry.id };
      }
    }
    throw new PairingError(401, 'STUDIO_AUTH_REQUIRED', 'Studio session token is invalid or expired.');
  }
}
