import type { LocalAiMapper, LocalAiMappingRequest } from './types.ts';

export interface LoopbackLocalAiOptions {
  enabled?: boolean;
  endpointUrl?: string;
  model?: string;
  timeoutMs?: number;
}

/**
 * Optional local-only AI schema mapper (loopback Ollama / compatible endpoint).
 * Disabled by default. Rejects non-loopback URLs to keep extracted DOM content local.
 */
export class LoopbackLocalAiMapper implements LocalAiMapper {
  readonly name = 'loopback_local_ai';
  private readonly enabled: boolean;
  private readonly endpointUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options?: LoopbackLocalAiOptions) {
    this.enabled = Boolean(options?.enabled);
    this.endpointUrl = options?.endpointUrl ?? 'http://127.0.0.1:11434/api/generate';
    this.model = options?.model ?? 'llama3.2';
    this.timeoutMs = options?.timeoutMs ?? 4_000;

    const parsed = new URL(this.endpointUrl);
    if (parsed.protocol !== 'http:' || (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost')) {
      throw new Error('Local AI mapper only permits loopback http://127.0.0.1 or http://localhost endpoints.');
    }
  }

  async mapFields(request: LocalAiMappingRequest): Promise<Record<string, { value: unknown; selector?: string; confidence?: number }>> {
    if (!this.enabled || !request.targetFields.length || !request.snippets.length) {
      return {};
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const prompt = JSON.stringify({
        task: 'Map missing DOM snippets to target schema fields strictly without inventing absent facts.',
        actorId: request.actorId,
        targetFields: request.targetFields,
        snippets: request.snippets.slice(0, 15),
      });
      const response = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: this.model, prompt, stream: false, format: 'json' }),
        signal: controller.signal,
      });
      if (!response.ok) return {};
      const data = await response.json() as { response?: string };
      if (!data.response) return {};
      const mapped = JSON.parse(data.response) as Record<string, unknown>;
      const out: Record<string, { value: unknown; confidence: number }> = {};
      for (const field of request.targetFields) {
        if (mapped[field] !== undefined && mapped[field] !== null && mapped[field] !== '') {
          out[field] = { value: mapped[field], confidence: 0.65 };
        }
      }
      return out;
    } catch {
      return {};
    } finally {
      clearTimeout(timer);
    }
  }
}
