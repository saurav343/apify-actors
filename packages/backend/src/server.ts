import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { TextDecoder } from 'node:util';
import { isRow, ActorError, execute } from '@linkedin-actors/core';
import { resolvePostInputShortLinks, type HostLookup } from '@linkedin-actors/domains/posts';
import { ACQUISITION_CONTRACT_VERSION, RightsViolationError, executeDirectViaContract } from '../../acquisition-contract/src/index.ts';
import { createAcquisition } from './acquisition.ts';
import { apiSchemas, definitions, summarize } from './catalog.ts';
import { exportRows } from './export.ts';
import type { Format } from './export.ts';
import { LinkedInCommunityError, type CommunityOperatorOptions } from './linkedin-community.ts';
import { isStudioPath, serveStudio } from './studio.ts';
import { wikidataCompanySource } from './wikidata-company.ts';

const defaultLimit = 8 * 1024 * 1024;
const formats = new Set(['json', 'jsonl', 'csv']);
const decoder = new TextDecoder('utf-8', { fatal: true });
const loopbackPeers = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

interface ServerOptions {
  host?: string;
  maxRequestBytes?: number;
  maxConcurrentRuns?: number;
  nycJobsFetch?: typeof fetch;
  experimentalNycJobs?: boolean;
  linkedinCommunity?: CommunityOperatorOptions;
  linkedinCommunityFetch?: typeof fetch;
  publisherFeeds?: unknown;
  publisherFetch?: typeof fetch;
  wikidataContact?: string;
  wikidataFetch?: typeof fetch;
  portfolioProfileUrls?: readonly string[];
  portfolioFetch?: typeof fetch;
  shortLinkFetch?: typeof fetch;
  shortLinkLookup?: HostLookup;
  browserServiceOrigin?: string;
}

class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

function allowMethod(request: IncomingMessage, response: ServerResponse, method: 'GET' | 'POST'): void {
  if (request.method === method) return;
  response.setHeader('Allow', method);
  throw new RequestError(405, 'METHOD_NOT_ALLOWED', `Use ${method} for this route.`);
}

function requireHost(request: IncomingMessage, boundHost: string): void {
  const host = request.headers.host;
  const allowed = ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(boundHost)
    ? ['127.0.0.1', 'localhost', '[::1]']
    : [boundHost.includes(':') && !boundHost.startsWith('[') ? `[${boundHost}]` : boundHost];
  const hostname = host?.match(/^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::\d+)?$/i)?.[1]?.toLowerCase();
  if (!hostname || !allowed.includes(hostname)) {
    throw new RequestError(421, 'UNRECOGNIZED_HOST', 'Use the address configured for this Actor server.');
  }
  const origin = request.headers.origin;
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) {
    throw new RequestError(403, 'CROSS_ORIGIN_DENIED', 'Use the same origin as the local backend.');
  }
}

async function readJson(request: IncomingMessage, limit: number): Promise<unknown> {
  const contentType = request.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new RequestError(415, 'JSON_REQUIRED', 'Send request data as application/json.');
  }
  if (request.headers['content-encoding'] && request.headers['content-encoding'] !== 'identity') {
    throw new RequestError(415, 'ENCODING_UNSUPPORTED', 'Send uncompressed UTF-8 JSON.');
  }
  const tooLarge = () => new RequestError(413, 'REQUEST_TOO_LARGE', 'The request exceeded the JSON byte limit.');
  if (Number(request.headers['content-length']) > limit) throw tooLarge();
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const raw of request.iterator({ destroyOnReturn: false })) {
    const chunk = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as Uint8Array);
    size += chunk.length;
    if (size > limit) throw tooLarge();
    chunks.push(chunk);
  }
  try {
    return JSON.parse(decoder.decode(Buffer.concat(chunks, size))) as unknown;
  } catch {
    throw new RequestError(400, 'INVALID_JSON', 'Send a valid UTF-8 JSON payload.');
  }
}

function parseFormat(query: URLSearchParams): Format {
  const values = query.getAll('format');
  const value = values[0] ?? 'json';
  if (values.length > 1 || !formats.has(value) || [...query.keys()].some(key => key !== 'format')) {
    throw new RequestError(400, 'INVALID_FORMAT', 'Choose one output format: json, jsonl, or csv.');
  }
  return value as Format;
}

function sendError(request: IncomingMessage, response: ServerResponse, error: unknown): void {
  if (response.headersSent || response.destroyed) {
    response.destroy();
    return;
  }
  if (!request.complete) {
    response.setHeader('Connection', 'close');
    request.resume();
  }
  if (error instanceof RequestError) {
    sendJson(response, error.status, { error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof LinkedInCommunityError) {
    let status = 422;
    if (error.code === 'LINKEDIN_PAGE_OUT_OF_SCOPE' || error.code === 'PAGE_ROLE_UNCONFIRMED' || error.status === 403) status = 403;
    else if (error.status === 429 || error.status === 503 || error.code === 'LINKEDIN_UNREACHABLE') status = 503;
    else if (error.status !== undefined || error.code === 'INVALID_RESPONSE' || error.code === 'LINKEDIN_SOURCE_NORMALIZATION_FAILED' ||
      error.code === 'PAGE_IDENTITY_MISMATCH') status = 502;
    const code = error.code === 'INVALID_RESPONSE' ? 'LINKEDIN_SOURCE_INVALID_RESPONSE' : error.code;
    const message = error.status === 401 ? 'LinkedIn returned HTTP 401. The operator can verify the backend OAuth token and its expiry.' : error.message;
    sendJson(response, status, { error: { code, message, upstreamStatus: error.status } });
    return;
  }
  if (error instanceof ActorError) {
    if (error.code === 'INVALID_OUTPUT') {
      sendJson(response, 500, { error: { code: error.code, message: 'The Actor result failed output validation.' } });
      return;
    }
    const status = error.code === 'INVALID_INPUT' || error.code === 'INVALID_JSON' ? 400
      : ['PUBLISHER_IDENTIFIER_OUT_OF_SCOPE', 'PUBLISHER_EMAIL_OUT_OF_SCOPE', 'PORTFOLIO_OUT_OF_SCOPE'].includes(error.code) ? 403
      : ['PUBLISHER_RATE_LIMITED', 'PUBLISHER_UNAVAILABLE', 'WIKIDATA_RATE_LIMITED', 'WIKIDATA_UNAVAILABLE', 'SHORTLINK_UNAVAILABLE'].includes(error.code) ? 503
      : ['WIKIDATA_BAD_RESPONSE', 'PORTFOLIO_BAD_RESPONSE'].includes(error.code) ? 502
      : error.code === 'PORTFOLIO_UNAVAILABLE' ? 503
      : error.code.startsWith('PUBLISHER_') ? 502
      : error.code === 'NYC_SOURCE_RATE_LIMITED' ? 503 : error.code.startsWith('NYC_SOURCE_') ? 502 : 422;
    sendJson(response, status, { error: { code: error.code, message: error.message } });
    return;
  }
  sendJson(response, 500, { error: { code: 'ACTOR_EXECUTION_FAILED', message: 'The Actor could not complete this request.' } });
}

export function createServer(options: ServerOptions = {}): Server {
  const host = options.host ?? '127.0.0.1';
  const limit = options.maxRequestBytes ?? defaultLimit;
  const maxRuns = options.maxConcurrentRuns ?? 2;
  if (options.linkedinCommunity && !['127.0.0.1', '::1'].includes(host)) {
    throw new Error('The managed LinkedIn Page requires a loopback backend address.');
  }
  if (options.publisherFeeds !== undefined && !['127.0.0.1', '::1'].includes(host)) {
    throw new Error('Independent publisher feeds require a loopback backend address.');
  }
  if (options.portfolioProfileUrls?.length && !['127.0.0.1', '::1'].includes(host)) {
    throw new Error('Approved owner portfolios require a loopback backend address.');
  }
  const acquisition = createAcquisition(options.experimentalNycJobs === true, options.nycJobsFetch,
    options.linkedinCommunity, options.linkedinCommunityFetch,
    { feeds: options.publisherFeeds, ...(options.publisherFetch ? { fetchFeed: options.publisherFetch } : {}) },
    options.wikidataContact ? { contact: options.wikidataContact, ...(options.wikidataFetch ? { fetchWikidata: options.wikidataFetch } : {}) } : undefined,
    options.portfolioProfileUrls ? { approvedUrls: options.portfolioProfileUrls,
      ...(options.portfolioFetch ? { fetchPublic: options.portfolioFetch } : {}) } : undefined);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > defaultLimit ||
      !Number.isSafeInteger(maxRuns) || maxRuns < 1) throw new Error('Invalid local backend limits.');
  let activeRuns = 0;

  async function route(request: IncomingMessage, response: ServerResponse): Promise<void> {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    requireHost(request, host.toLowerCase());
    const rawUrl = request.url ?? '';
    if (!rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
      throw new RequestError(400, 'INVALID_ROUTE', 'Provide a relative API path.');
    }
    const { pathname, searchParams } = new URL(rawUrl, 'http://actor.invalid');
    if (isStudioPath(pathname)) {
      allowMethod(request, response, 'GET');
      await serveStudio(pathname, response, options.browserServiceOrigin);
      return;
    }
    if (pathname === '/health') {
      allowMethod(request, response, 'GET');
      sendJson(response, 200, { status: 'ok' });
      return;
    }
    if (pathname === '/api/actors') {
      allowMethod(request, response, 'GET');
      sendJson(response, 200, { actors: [...definitions.values()].map(definition => summarize(definition, acquisition)) });
      return;
    }
    const match = /^\/api\/actors\/([a-z0-9-]+)(\/run)?$/u.exec(pathname);
    if (!match?.[1]) throw new RequestError(404, 'ROUTE_NOT_FOUND', 'Unknown API route.');
    const definition = definitions.get(match[1]);
    if (!definition) throw new RequestError(404, 'ACTOR_NOT_FOUND', 'Unknown Actor identifier.');
    if (!match[2]) {
      allowMethod(request, response, 'GET');
      sendJson(response, 200, {
        ...summarize(definition, acquisition), ...apiSchemas(definition, acquisition),
      });
      return;
    }
    allowMethod(request, response, 'POST');
    const format = parseFormat(searchParams);
    if (activeRuns >= maxRuns) throw new RequestError(429, 'SERVER_BUSY', 'Wait for an active Actor run to finish.');
    activeRuns++;
    try {
      const start = performance.now();
      const rawInput = await readJson(request, limit);
      const prepared = isRow(rawInput)
        ? await resolvePostInputShortLinks(definition.id, rawInput, options.shortLinkFetch, options.shortLinkLookup)
        : { input: rawInput, resolvedShortLinks: [] };
      const input = prepared.input;
      const publisher = acquisition.publisherForRequest(definition.id, input);
      if (publisher) {
        if (!loopbackPeers.has(request.socket.remoteAddress ?? '')) {
          throw new RequestError(403, 'PUBLISHER_LOCAL_ONLY', 'Use the publisher feed from the local machine.');
        }
        if (publisher.displayOnly && format !== 'json') {
          throw new RequestError(403, 'PUBLISHER_EXPORT_NOT_PERMITTED', 'The publisher grant only permits displaying these results.');
        }
      }
      if (acquisition.portfolioForRequest(definition.id, input)) {
        if (!loopbackPeers.has(request.socket.remoteAddress ?? '')) {
          throw new RequestError(403, 'PORTFOLIO_LOCAL_ONLY', 'Use the approved portfolio from the local machine.');
        }
        if (format !== 'json') {
          throw new RequestError(403, 'PORTFOLIO_EXPORT_NOT_PERMITTED', 'Approved portfolio results are available for display only.');
        }
      }
      if (acquisition.managesRequest(definition.id, input)) {
        if (!loopbackPeers.has(request.socket.remoteAddress ?? '')) {
          throw new RequestError(403, 'LINKEDIN_LOCAL_ONLY', 'Use the managed Page from the local machine.');
        }
        if (format !== 'json') {
          throw new RequestError(403, 'LINKEDIN_EXPORT_NOT_PERMITTED', 'Managed LinkedIn Page results are available for display only.');
        }
      }
      const acquired = await acquisition.resolve(definition, input);
      let result: ReturnType<typeof execute>;
      let contractVersion: string = ACQUISITION_CONTRACT_VERSION;
      try {
        const directHandoff = executeDirectViaContract(definition, acquired?.actorInput ?? input, {
          requestId: `modea_${randomUUID()}`,
          ...(acquired ? { sourceType: acquired.source } : {}),
          ...(acquired ? { publisherDisplayOnly: Boolean(acquired.displayOnly) } : {}),
          requestedAction: format === 'json' ? 'display' : 'export',
        });
        result = directHandoff.result;
        if (directHandoff.envelope) contractVersion = directHandoff.envelope.contractVersion;
      } catch (error) {
        if (error instanceof RightsViolationError) {
          throw new RequestError(403, 'EXPORT_NOT_PERMITTED', error.message);
        }
        if (!(error instanceof ActorError) || error.code !== 'LIVE_SOURCE_BLOCKED') throw error;
        const reason = acquisition.linkedinStatus(definition.id);
        const unconfiguredSources = acquisition.missingSources(definition.id);
        const resolutionPrefix = prepared.resolvedShortLinks.length
          ? `Resolved short URL ${prepared.resolvedShortLinks.map(item => `${item.submitted} -> ${item.postId}`).join(', ')} to canonical LinkedIn post identity; live post acquisition failed: `
          : '';
        const baseMessage = unconfiguredSources.includes(wikidataCompanySource)
          ? 'Wikidata company enrichment is available. The backend operator contact is missing.'
          : unconfiguredSources.length ? 'The independent publisher adapter needs an approved feed for this Actor.'
          : reason === 'ADAPTER_NOT_IMPLEMENTED' ? 'This Actor has no live LinkedIn acquisition adapter.'
          : 'This Actor has no active LinkedIn source configured on the backend.';
        const message = `${resolutionPrefix}${baseMessage}`;
        sendJson(response, 422, { error: { code: error.code, stage: 'source_selection', reason, message,
          ...(unconfiguredSources.length ? { unconfiguredSources } : {}),
          ...(prepared.resolvedShortLinks.length ? { resolvedShortLinks: prepared.resolvedShortLinks } : {}) } });
        return;
      }
      const source = acquired?.source ?? result.source;
      const rows = acquired ? result.rows.map(row => ({ ...row, source_provenance: acquired.provenanceForRow?.(row) ?? acquired.provenance })) : result.rows;
      const rowCount = rows.length;
      response.setHeader('X-Acquisition-Contract', contractVersion);
      if (format === 'json') {
        sendJson(response, 200, {
          actor: definition.id, source, rowCount, ...(acquired?.missingIds ? { missingIds: acquired.missingIds } : {}),
          ...(prepared.resolvedShortLinks.length ? { resolvedShortLinks: prepared.resolvedShortLinks } : {}),
          ...(acquired?.displayOnly ? { displayOnly: true, provenance: acquired.provenance } : {}),
          durationMs: Math.round(performance.now() - start), rows,
        });
        return;
      }
      response.writeHead(200, {
        'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/x-ndjson; charset=utf-8',
        'Content-Disposition': `attachment; filename="${definition.id}.${format}"`,
        'X-Actor-Row-Count': String(rowCount),
        ...(acquired ? { 'X-Actor-Source': source } : {}),
      });
      await pipeline(Readable.from(exportRows(rows, format)), response);
    } finally {
      activeRuns--;
    }
  }

  const server = createHttpServer({ requestTimeout: 30_000, headersTimeout: 10_000 }, (request, response) => {
    void route(request, response).catch(error => sendError(request, response, error));
  });
  server.maxConnections = 64;
  return server;
}
