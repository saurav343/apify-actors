import { Buffer } from 'node:buffer';
import { ActorError, isRow, type Row } from '@linkedin-actors/core';
import { badFeed, publisherContracts } from './publisher-fields.ts';

export const publisherFeedSource = 'independent_publisher_feed';
const maxRecords = 1000;
const maxBytes = 4 * 1024 * 1024;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

function configError(field: string): never {
  throw new Error(`Invalid independent publisher configuration (${field}).`);
}

function httpsUrl(value: unknown): URL | undefined {
  if (typeof value !== 'string' || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash) return url;
  } catch { /* Invalid URL. */ }
  return undefined;
}

type Contract = NonNullable<ReturnType<typeof publisherContracts.get>>;

function linkedinLink(value: unknown, contract: Contract) {
  const url = httpsUrl(value);
  if (!url || url.port || !/^(?:[a-z0-9-]+\.)*linkedin\.com$/i.test(url.hostname) || !contract.paths.test(url.pathname)) return undefined;
  const key = contract.identify(url.href);
  return key ? { key, url: url.href } : undefined;
}

interface Binding { key: string; url: string; publisherId: string }

function buildAdapter(raw: Row, contract: Contract, fetchFeed: typeof fetch) {
  const datasetId = raw['datasetId'];
  const publisher = raw['publisher'];
  const endpoint = httpsUrl(raw['endpoint']);
  const permission = raw['permissions'];
  const maxAgeSeconds = raw['maxAgeSeconds'];
  if (typeof datasetId !== 'string' || !idPattern.test(datasetId) || typeof publisher !== 'string' ||
      !publisher.trim() || publisher.length > 160 || !endpoint) configError('publisher or endpoint');
  if (!isRow(permission) || permission['acquire'] !== true || permission['display'] !== true ||
      typeof permission['retain'] !== 'boolean' || typeof permission['export'] !== 'boolean') configError('permissions');
  const grant = httpsUrl(permission['evidenceUrl']);
  if (!grant) configError('permission evidence URL');
  if (typeof maxAgeSeconds !== 'number' || !Number.isSafeInteger(maxAgeSeconds * 1000) ||
      !Number.isSafeInteger(maxAgeSeconds) || maxAgeSeconds <= 0) configError('maxAgeSeconds');
  const mappings = raw['mappings'];
  if (!Array.isArray(mappings) || mappings.length < 1 || mappings.length > maxRecords) configError('mappings');

  const byKey = new Map<string, Binding>();
  const byId = new Map<string, Binding>();
  for (const row of mappings) {
    if (!isRow(row)) configError('mapping');
    const publisherId = row['publisherId'];
    const link = linkedinLink(row['linkedinUrl'], contract);
    if (typeof publisherId !== 'string' || !idPattern.test(publisherId) || !link ||
        byKey.has(link.key) || byId.has(publisherId)) configError('duplicate or invalid mapping');
    const binding = { ...link, publisherId };
    byKey.set(link.key, binding);
    byId.set(publisherId, binding);
  }

  const displayOnly = permission['retain'] !== true || permission['export'] !== true;
  const datasetUrl = endpoint.href;
  const permissionUrl = grant.href;
  return { displayOnly, covers: (value: unknown) => byKey.has(contract.identify(value) ?? ''), async acquire(input: Row) {
    if (input['includeEmail'] === true) {
      throw new ActorError('PUBLISHER_EMAIL_OUT_OF_SCOPE', 'Independent publisher feeds do not expose email addresses.');
    }
    const supplied = input[contract.selector];
    const selectors = (Array.isArray(supplied) ? supplied : [supplied]).flatMap(value =>
      contract.commaSeparated && typeof value === 'string' ? value.split(',') : [value]);
    if (selectors.length > maxRecords) throw new ActorError('INVALID_INPUT', 'Use at most 1000 publisher identifiers per run.');
    const selected = new Set<string>();
    for (const value of selectors) {
      const key = contract.identify(value);
      if (!key) throw new ActorError('INVALID_INPUT', 'One of the supplied identifiers is invalid.');
      const mapping = byKey.get(key);
      if (!mapping) throw new ActorError('PUBLISHER_IDENTIFIER_OUT_OF_SCOPE', 'One of the identifiers has no approved publisher mapping.');
      selected.add(mapping.publisherId);
    }

    const feed = await retrieve(datasetUrl, fetchFeed);
    const now = Date.now();
    if (!isRow(feed) || feed['version'] !== 1 || feed['datasetId'] !== datasetId ||
        !Array.isArray(feed['records']) || feed['records'].length > maxRecords) throw badFeed();
    const publishedAt = feed['publishedAt'];
    if (typeof publishedAt !== 'string' || !timePattern.test(publishedAt)) throw badFeed();
    const published = Date.parse(publishedAt);
    if (!Number.isFinite(published) || new Date(published).toISOString() !== publishedAt.replace(/(?<=\d{2}:\d{2}:\d{2})Z$/, '.000Z') ||
        published > now) throw badFeed();
    if (now - published > maxAgeSeconds * 1000) throw new ActorError('PUBLISHER_SNAPSHOT_STALE', 'The publisher snapshot exceeds its configured freshness limit.');

    const data = new Map<string, Row>();
    const seen = new Set<string>();
    for (const row of feed['records']) {
      if (!isRow(row) || !isRow(row['fields']) || typeof row['publisherId'] !== 'string') throw badFeed();
      const id = row['publisherId'];
      const binding = byId.get(id);
      if (!binding || seen.has(id) || linkedinLink(row['linkedinUrl'], contract)?.key !== binding.key) throw badFeed();
      seen.add(id);
      if (selected.has(id)) data.set(id, contract.normalize(row['fields'], binding.url, binding.key));
    }
    if (!data.size) throw new ActorError('RECORD_NOT_FOUND', 'The publisher snapshot has no records for the approved identifiers.');

    const missingIds = [...selected].filter(id => !data.has(id)).map(id => byId.get(id)!.url);
    return {
      actorInput: { ...input, sourceData: { [contract.collection]: [...data.values()] } },
      missingIds,
      ...(displayOnly ? { displayOnly: true as const } : {}),
      provenance: { provider: publisherFeedSource, origin: 'independent_publisher', publisher, dataset_id: datasetId,
        dataset_url: datasetUrl, permission_url: permissionUrl, published_at: publishedAt, retrieved_at: new Date(now).toISOString(),
        identifier_namespace: 'linkedin_reference', mapping: 'operator_approved_publisher_id' },
    };
  } };
}

async function retrieve(url: string, fetchFeed: typeof fetch): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFeed(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new ActorError('PUBLISHER_UNAVAILABLE', 'Could not connect to the configured publisher feed.');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 401 || response.status === 403) {
      throw new ActorError('PUBLISHER_ACCESS_DENIED', 'The publisher did not allow a token-free request.');
    }
    if (response.status === 429) throw new ActorError('PUBLISHER_RATE_LIMITED', 'The publisher is rate limiting requests.');
    throw new ActorError('PUBLISHER_UNAVAILABLE', `The publisher returned HTTP ${response.status}.`);
  }
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') ||
      Number(response.headers.get('content-length')) > maxBytes || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw badFeed();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw badFeed();
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes))) as unknown;
  } catch {
    throw badFeed();
  } finally { reader.releaseLock(); }
}

export function publisherFeeds(config: unknown, fetchFeed: typeof fetch = fetch) {
  const adapters = new Map<string, ReturnType<typeof buildAdapter>>();
  if (config === undefined) return adapters;
  if (!Array.isArray(config)) configError('feeds');
  for (const raw of config) {
    if (!isRow(raw) || !Array.isArray(raw['actors']) || !raw['actors'].length) configError('actors');
    for (const actor of raw['actors']) {
      const contract = typeof actor === 'string' ? publisherContracts.get(actor) : undefined;
      if (!contract || adapters.has(actor)) configError('unknown or duplicate Actor');
      adapters.set(actor, buildAdapter(raw, contract, fetchFeed));
    }
  }
  return adapters;
}
