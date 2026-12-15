import { ActorError, isRow, type Row } from '@linkedin-actors/core';

const origin = 'https://api.linkedin.com';
const pageSize = 10;
const pageBudget = 3;
const maxResponseBytes = 2 * 1024 * 1024;
const postUrnPattern = /^urn:li:(?:share|ugcPost):[1-9]\d{0,23}$/;
const defaultVersion = '202611';

export const linkedinCommunitySource = 'linkedin_community_management';
export const linkedinCompanyPostsActor = '12-company-posts';

export interface CommunityOperatorOptions {
  page?: string;
  accessToken?: string;
}

export interface CommunityProbeOptions {
  accessToken: string;
  organization?: string;
  page?: string;
  version?: string;
  post?: string;
  sampleDetail?: boolean;
  engagement?: boolean;
}

type Endpoint = 'organizationAcls' | 'organizations' | 'posts' | 'socialMetadata';

export class LinkedInCommunityError extends Error {
  readonly code: string;
  readonly status: number | undefined;
  readonly retryAfter: string | undefined;

  constructor(code: string, message: string, status?: number, retryAfter?: string) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function invalidResponse(endpoint: Endpoint): LinkedInCommunityError {
  return new LinkedInCommunityError('INVALID_RESPONSE', `${endpoint} returned an unexpected response.`);
}

function organizationId(value: string): string | undefined {
  return /^(?:urn:li:organization:)?([1-9]\d{0,23})$/.exec(value)?.[1];
}

function pageSlug(value: string): string | undefined {
  if (/^[\da-z][\da-z-]*$/i.test(value)) return value.toLowerCase();
  try {
    const address = new URL(value);
    if (address.origin !== 'https://www.linkedin.com' && address.origin !== 'https://linkedin.com') return undefined;
    if (address.username || address.password) return undefined;
    return /^\/company\/([\da-z][\da-z-]*)(?:\/(?:home|about|posts|jobs|people|life|events|videos|mycompany))?\/?$/i.exec(address.pathname)?.[1]?.toLowerCase();
  } catch {
    return undefined;
  }
}

function matchingOrganizationId(company: Row | undefined, slug: string): string | undefined {
  if (typeof company?.['vanityName'] !== 'string' || company['vanityName'].toLowerCase() !== slug) return undefined;
  const id = company['id'];
  const numeric = typeof id === 'string' || (typeof id === 'number' && Number.isSafeInteger(id)) ? String(id) : '';
  return /^[1-9]\d{0,23}$/.test(numeric) ? numeric : undefined;
}

async function readJson(response: Response, endpoint: Endpoint): Promise<Row> {
  if (!response.headers.get('content-type')?.toLowerCase().match(/^application\/json(?:\s*;|$)/) ||
    Number(response.headers.get('content-length')) > maxResponseBytes || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw invalidResponse(endpoint);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > maxResponseBytes) {
        await reader.cancel();
        throw invalidResponse(endpoint);
      }
      chunks.push(part.value);
    }
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes)));
    if (!isRow(parsed)) throw invalidResponse(endpoint);
    return parsed;
  } catch {
    throw invalidResponse(endpoint);
  } finally {
    reader.releaseLock();
  }
}

function elements(result: Row, endpoint: Endpoint, maximum = pageSize): Row[] {
  const items = result['elements'];
  if (!Array.isArray(items) || items.length > maximum || !items.every(isRow)) throw invalidResponse(endpoint);
  return items;
}

function nextStart(result: Row, endpoint: 'posts' | 'organizationAcls', start: number): number | undefined {
  const paging = result['paging'];
  if (!isRow(paging)) throw invalidResponse(endpoint);
  const links = paging['links'];
  if (!Array.isArray(links)) throw invalidResponse(endpoint);
  const next = links.filter(link => isRow(link) && link['rel'] === 'next');
  if (next.length === 0) return undefined;
  if (next.length !== 1 || typeof next[0]['href'] !== 'string') throw invalidResponse(endpoint);
  try {
    const href = new URL(next[0]['href'], `${origin}/rest/${endpoint}`);
    if (href.origin !== origin || href.pathname !== `/rest/${endpoint}` || href.username || href.password) throw invalidResponse(endpoint);
    const offsets = href.searchParams.getAll('start');
    const offset = Number(offsets[0]);
    if (offsets.length !== 1 || !/^\d+$/.test(offsets[0]!) || !Number.isSafeInteger(offset) || offset <= start) throw invalidResponse(endpoint);
    return offset;
  } catch {
    throw invalidResponse(endpoint);
  }
}

function postFields(post: Row): string[] {
  return ['id', 'author', 'commentary', 'content', 'createdAt', 'publishedAt', 'lastModifiedAt', 'reshareContext',
    'visibility', 'lifecycleState'].filter(field => Object.hasOwn(post, field) && post[field] != null);
}

function validToken(token: string): boolean {
  return /^[\x21-\x7e]+$/.test(token);
}

function createCommunityClient(accessToken: string, version: string, fetchApi: typeof fetch) {
  let requests = 0;

  async function get(endpoint: Endpoint, params: Record<string, string> = {}, entity?: string, finder = false): Promise<Row> {
    const url = new URL(`/rest/${endpoint}${entity ? `/${encodeURIComponent(entity)}` : ''}`, origin);
    url.search = new URLSearchParams(params).toString();
    let response: Response;
    try {
      requests++;
      response = await fetchApi(url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `Bearer ${accessToken}`, 'LinkedIn-Version': version, Accept: 'application/json',
          'X-Restli-Protocol-Version': '2.0.0', ...(finder ? { 'X-RestLi-Method': 'FINDER' } : {}) } });
    } catch {
      throw new LinkedInCommunityError('LINKEDIN_UNREACHABLE', `${endpoint} could not be reached.`);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      const code = response.status === 429 ? 'LINKEDIN_RATE_LIMITED' : response.status === 401 ? 'LINKEDIN_TOKEN_REJECTED'
        : response.status === 403 ? 'LINKEDIN_PERMISSION_DENIED' : 'LINKEDIN_HTTP_ERROR';
      const retry = response.headers.get('retry-after');
      throw new LinkedInCommunityError(code, `${endpoint} returned HTTP ${response.status}.`, response.status,
        retry && /^\d{1,9}$/.test(retry) ? retry : undefined);
    }
    return readJson(response, endpoint);
  }
  return { get, requestCount: () => requests };
}

async function resolveApprovedCompany(get: ReturnType<typeof createCommunityClient>['get'], suppliedId: string | undefined, slug: string | undefined) {
  let id = suppliedId;
  if (!id && slug) {
    const result = await get('organizations', { q: 'vanityName', vanityName: slug }, undefined, true);
    const matches = elements(result, 'organizations');
    if (matches.length === 1) id = matchingOrganizationId(matches[0], slug);
  }
  if (!id) throw new LinkedInCommunityError('PAGE_IDENTITY_MISMATCH', 'LinkedIn did not return exactly one identifiable organization for the supplied Page.');
  const author = `urn:li:organization:${id}`;
  let approved = false;
  let aclStart: number | undefined = 0;
  for (let page = 0; page < pageBudget && aclStart !== undefined; page++) {
    const result = await get('organizationAcls', { q: 'roleAssignee', role: 'ADMINISTRATOR', state: 'APPROVED',
      start: String(aclStart), count: String(pageSize) }, undefined, true);
    approved = elements(result, 'organizationAcls').some(acl => {
      const target = acl['organizationTarget'];
      const organization = acl['organization'];
      return (target ?? organization) === author && (target === undefined || organization === undefined || target === organization) &&
        acl['role'] === 'ADMINISTRATOR' && acl['state'] === 'APPROVED';
    });
    if (approved) break;
    aclStart = nextStart(result, 'organizationAcls', aclStart);
  }
  if (!approved) throw new LinkedInCommunityError('PAGE_ROLE_UNCONFIRMED', 'LinkedIn did not confirm an approved administrator role for this Page within the lookup limit.');

  let company: Row | undefined;
  if (slug) {
    company = await get('organizations', {}, id);
    if (matchingOrganizationId(company, slug) !== id) {
      throw new LinkedInCommunityError('PAGE_IDENTITY_MISMATCH', 'The supplied company URL or slug does not resolve to the approved organization.');
    }
  }
  return { id, author, company };
}

/** A bounded diagnostic for an approved app's single managed Page. Raw API data is neither returned nor persisted. */
export async function probeLinkedInCommunity(options: CommunityProbeOptions, fetchApi: typeof fetch = fetch) {
  const suppliedId = options.organization === undefined ? undefined : organizationId(options.organization);
  const slug = options.page === undefined ? undefined : pageSlug(options.page);
  const version = options.version ?? defaultVersion;
  const post = options.post;
  if ((!suppliedId && !slug) || (options.organization !== undefined && !suppliedId) ||
    (options.page !== undefined && !slug) || !/^20\d\d(?:0[1-9]|1[0-2])$/.test(version) ||
    (post !== undefined && !postUrnPattern.test(post)) || (post !== undefined && options.sampleDetail) ||
    (options.engagement && !post && !options.sampleDetail)) {
    throw new LinkedInCommunityError('INVALID_INPUT', 'Use an organization ID, organization URN or company Page URL or slug. Detail requires a typed share or UGC Post URN.');
  }
  if (!validToken(options.accessToken)) {
    throw new LinkedInCommunityError('APPROVED_TOKEN_REQUIRED', 'Set the approved app’s member OAuth access token locally.');
  }
  const { get, requestCount } = createCommunityClient(options.accessToken, version, fetchApi);
  const { author, company } = await resolveApprovedCompany(get, suppliedId, slug);
  const organizationFields = company && ['id', 'localizedName', 'vanityName', 'localizedWebsite', 'locations', 'logoV2', 'localizedDescription',
    'industries', 'localizedSpecialties', 'staffCountRange', 'foundedOn'].filter(field => company[field] != null);

  const owned = new Set<string>();
  const observedFields = new Set<string>();
  let start: number | undefined = 0;
  let pagesRead = 0;
  while (start !== undefined && pagesRead < pageBudget) {
    const result = await get('posts', { q: 'author', author, start: String(start), count: String(pageSize),
      viewContext: 'READER', sortBy: 'CREATED' }, undefined, true);
    for (const entry of elements(result, 'posts')) {
      const urn = entry['id'];
      if (entry['author'] !== author || typeof urn !== 'string' || !postUrnPattern.test(urn)) throw invalidResponse('posts');
      if (entry['lifecycleState'] !== 'PUBLISHED') continue;
      owned.add(urn);
      for (const field of postFields(entry)) observedFields.add(field);
    }
    pagesRead++;
    start = nextStart(result, 'posts', start);
  }

  let detailFields: string[] | undefined;
  let engagementFields: string[] | undefined;
  const target = post ?? (options.sampleDetail ? owned.values().next().value : undefined);
  if (options.sampleDetail && !target) throw new LinkedInCommunityError('NO_PUBLISHED_POST', 'The managed Page returned no published post within the probe limit.');
  if (target) {
    if (!owned.has(target)) throw new LinkedInCommunityError('POST_NOT_IN_PAGE_SCOPE', 'The typed post URN was not confirmed by the managed-Page finder within the probe limit.');
    const detail = await get('posts', { viewContext: 'READER' }, target);
    if (detail['id'] !== target || detail['author'] !== author || detail['lifecycleState'] !== 'PUBLISHED') throw invalidResponse('posts');
    detailFields = postFields(detail);
    if (options.engagement) {
      const summary = await get('socialMetadata', {}, target);
      if (summary['entity'] !== target) {
        throw new LinkedInCommunityError('POST_ID_MAPPING_UNCONFIRMED', 'Social Metadata returned a different entity URN. The probe cannot attribute it to the requested post.');
      }
      engagementFields = ['reactionSummaries', 'commentSummary', 'commentsState'].filter(field => summary[field] != null);
    }
  }
  return { source: linkedinCommunitySource, version, administratorConfirmed: true, organizationBindingChecked: Boolean(slug),
    organizationFields, postFinder: { pagesRead, uniquePublishedPosts: owned.size, morePages: start !== undefined,
      observedFields: [...observedFields].sort() }, detailFields, engagementFields, requests: requestCount() };
}

export function communityConfiguration(options: CommunityOperatorOptions | undefined) {
  if (!options?.page) return 'OPERATOR_CONFIGURATION_MISSING';
  if (!pageSlug(options.page)) return 'OPERATOR_CONFIGURATION_INVALID';
  if (!options.accessToken) return 'LINKEDIN_TOKEN_MISSING';
  if (!validToken(options.accessToken)) return 'LINKEDIN_TOKEN_INVALID';
  return 'CONFIGURED_UNVERIFIED';
}

function readTimestamp(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    const timestamp = new Date(value);
    if (Number.isFinite(timestamp.getTime())) return timestamp.toISOString();
  }
  throw failedNormalization();
}

function failedNormalization(): LinkedInCommunityError {
  return new LinkedInCommunityError('LINKEDIN_SOURCE_NORMALIZATION_FAILED', 'A LinkedIn post field could not be normalized safely.');
}

export async function acquireLinkedInCompanyPosts(input: Row, options: CommunityOperatorOptions, fetchApi: typeof fetch = fetch) {
  const config = communityConfiguration(options);
  if (config !== 'CONFIGURED_UNVERIFIED') {
    throw new LinkedInCommunityError(config, 'Set the approved Page and operator OAuth access token on the local backend.');
  }
  const slug = pageSlug(options.page!)!;
  if (pageSlug(input['company_name'] as string) !== slug) {
    throw new LinkedInCommunityError('LINKEDIN_PAGE_OUT_OF_SCOPE', 'This Actor can retrieve posts only from the Page configured by the operator.');
  }
  const limit = input['limit'] as number;
  const offset = ((input['page_number'] as number) - 1) * limit;
  if (!Number.isSafeInteger(offset) || offset > 2_147_483_647 || input['sort'] !== 'recent') {
    throw new ActorError('INVALID_INPUT', 'Use recent ordering and a page offset within the LinkedIn API range.');
  }

  const { get } = createCommunityClient(options.accessToken!, defaultVersion, fetchApi);
  const { id, author } = await resolveApprovedCompany(get, undefined, slug);
  const result = await get('posts', { q: 'author', author, start: String(offset), count: String(limit),
    viewContext: 'READER', sortBy: 'CREATED' }, undefined, true);
  const posts: Row[] = [];
  const seen = new Set<string>();
  for (const entry of elements(result, 'posts', limit)) {
    const urn = entry['id'];
    if (entry['author'] !== author || typeof urn !== 'string' || !postUrnPattern.test(urn) || seen.has(urn)) throw invalidResponse('posts');
    seen.add(urn);
    const distribution = entry['distribution'];
    if (entry['lifecycleState'] !== 'PUBLISHED' || entry['visibility'] !== 'PUBLIC' ||
      !isRow(distribution) || distribution['feedDistribution'] !== 'MAIN_FEED' || entry['adContext'] || entry['reshareContext']) continue;
    const text = entry['commentary'];
    if (text !== undefined && typeof text !== 'string') throw failedNormalization();
    const publishedAt = readTimestamp(entry['publishedAt']);
    const createdAt = readTimestamp(entry['createdAt']);
    posts.push({ urn, company_id: id, company_slug: slug, author: { urn: author },
      ...(text !== undefined ? { text } : {}), ...(publishedAt ? { posted_at: publishedAt } : {}),
      ...(createdAt ? { created_at: createdAt } : {}) });
  }
  const nextOffset = nextStart(result, 'posts', offset);
  return {
    actorInput: { ...input, page_number: 1, sourceData: { posts } },
    provenance: { source: linkedinCommunitySource, publisher: 'LinkedIn', endpoint: `${origin}/rest/posts`,
      apiVersion: defaultVersion, organization: author, page: `https://www.linkedin.com/company/${slug}/`,
      retrievedAt: new Date().toISOString(), upstreamSort: 'CREATED', requestedOffset: offset, requestedLimit: limit,
      excludedRecords: seen.size - posts.length, ...(nextOffset !== undefined ? { nextOffset } : {}) },
  };
}
