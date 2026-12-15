import { ActorError, isRow, type Row } from '@linkedin-actors/core';
import { companyKey, companySlug } from '@linkedin-actors/domains/companies';

export const wikidataCompanySource = 'wikidata_company';
export const wikidataCompanyDetailsActor = '02-company-detail';
const searchActor = '04-company-search';
const actionApi = 'https://www.wikidata.org/w/api.php';
const queryService = 'https://query.wikidata.org/sparql';
const entityId = /^Q[1-9]\d*$/;
const slugPattern = /^[\p{L}\p{N}][\p{L}\p{N}_.&'，-]{0,127}$/u;
const numericCompanyId = /^[1-9]\d{0,31}$/;
const scope = 50;
const detailMaxIdentifiers = 1000;
const cacheTime = 5 * 60_000;
const byteLimit = 8 * 1024 * 1024;
const maxSparqlEncodedLength = 3200;

function chunks<T>(items: readonly T[], size = scope): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

export function supportsWikidataCompany(actor: string): boolean {
  return actor === wikidataCompanyDetailsActor || actor === searchActor;
}

const row = (value: unknown): Row => isRow(value) ? value : {};
const text = (value: unknown): string | undefined => typeof value === 'string' ? value : undefined;
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.filter(isRow) : [];
const badResponse = () => new ActorError('WIKIDATA_BAD_RESPONSE', 'Wikidata returned an invalid response.');
const unavailable = () => new ActorError('WIKIDATA_UNAVAILABLE', 'Wikidata is currently unavailable.');

async function responseJson(response: Response): Promise<Row> {
  if (!response.body || Number(response.headers.get('content-length')) > byteLimit) {
    await response.body?.cancel().catch(() => {});
    throw badResponse();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read().catch(() => { throw unavailable(); });
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > byteLimit) {
        await reader.cancel().catch(() => {});
        throw badResponse();
      }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  let value: unknown;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes))); }
  catch { throw badResponse(); }
  if (!isRow(value)) throw badResponse();
  return value;
}

function contactAgent(contact: string): string {
  if (contact.length > 200 || !/^(?:https:\/\/[a-z0-9.-]+(?:\/[^()\s]*)?|[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,})$/i.test(contact)) {
    throw new Error('Configure ACTOR_WIKIDATA_CONTACT with a public project contact URL or email address.');
  }
  return `ActorStudioWikidata/0.1 (${contact}) Node.js/${process.versions.node}`;
}

function transport(contact: string, fetchWikidata: typeof fetch) {
  const agent = contactAgent(contact);
  const cache = new Map<string, { data: Row; retrievedAt: number }>();
  const minIntervalMs = fetchWikidata === fetch ? 120 : 0;
  let next = Promise.resolve();
  let lastNetworkAt = 0;
  let backoffUntil = 0;
  async function get(endpoint: string, params: Record<string, string>) {
    const url = `${endpoint}?${new URLSearchParams(params)}`;
    const cached = cache.get(url);
    if (cached && Date.now() - cached.retrievedAt < cacheTime) return cached;
    if (Date.now() < backoffUntil) throw new ActorError('WIKIDATA_RATE_LIMITED', 'Wikidata requested a pause before further requests.');
    if (minIntervalMs > 0 && lastNetworkAt > 0) {
      const waitMs = minIntervalMs - (Date.now() - lastNetworkAt);
      if (waitMs > 0) await new Promise<void>(resolve => setTimeout(resolve, waitMs));
    }
    lastNetworkAt = Date.now();
    let response: Response;
    try {
      response = await fetchWikidata(url, { signal: AbortSignal.timeout(12_000), redirect: 'error', headers: {
        'User-Agent': agent, Accept: endpoint === queryService ? 'application/sparql-results+json' : 'application/json',
      } });
    } catch { throw unavailable(); }
    const pause = () => {
      const header = response.headers.get('retry-after');
      const retry = header === null ? NaN : /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header);
      backoffUntil = Number.isFinite(retry) ? Math.max(retry, Date.now() + 5000) : Date.now() + 60_000;
      return new ActorError('WIKIDATA_RATE_LIMITED', 'Wikidata requested a pause before further requests.');
    };
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 429 || (response.status === 503 && response.headers.has('retry-after'))) throw pause();
      throw unavailable();
    }
    const data = await responseJson(response);
    if (isRow(data['error'])) {
      if (['ratelimited', 'maxlag'].includes(String(data['error']['code']))) throw pause();
      throw badResponse();
    }
    const result = { data, retrievedAt: Date.now() };
    cache.delete(url);
    if (cache.size === 24) cache.delete(cache.keys().next().value!);
    cache.set(url, result);
    return result;
  }
  return (endpoint: string, params: Record<string, string>) => {
    const request = next.then(() => get(endpoint, params));
    next = request.then(() => {}, () => {});
    return request;
  };
}

function statements(entity: Row, prop: string): Row[] {
  return rows(row(entity['claims'])[prop]).filter(claim => claim['rank'] !== 'deprecated' &&
    !rows(row(claim['qualifiers'])['P582']).length && row(claim['mainsnak'])['snaktype'] === 'value');
}

function preferred(claims: Row[]): Row[] {
  const preferredClaims = claims.filter(claim => claim['rank'] === 'preferred');
  return preferredClaims.length ? preferredClaims : claims;
}

function value(claim: Row): unknown {
  return row(row(claim['mainsnak'])['datavalue'])['value'];
}

function linkedSlugs(entity: Row): string[] {
  return [...new Set(statements(entity, 'P4264').map(value).filter((slug): slug is string =>
    typeof slug === 'string' && slugPattern.test(slug)))];
}

function qualifiedCompanyIds(entity: Row): Map<string, string> {
  const idsBySlug = new Map<string, Set<string>>();
  const slugsById = new Map<string, Set<string>>();
  for (const claim of statements(entity, 'P4264')) {
    const slug = value(claim);
    if (typeof slug !== 'string' || !slugPattern.test(slug)) continue;
    for (const qualifier of rows(row(claim['qualifiers'])['P14756'])) {
      const id = row(qualifier['datavalue'])['value'];
      if (qualifier['snaktype'] !== 'value' || typeof id !== 'string' || !numericCompanyId.test(id)) continue;
      const ids = idsBySlug.get(slug) ?? new Set<string>();
      const slugs = slugsById.get(id) ?? new Set<string>();
      ids.add(id);
      slugs.add(slug);
      idsBySlug.set(slug, ids);
      slugsById.set(id, slugs);
    }
  }
  return new Map([...idsBySlug].flatMap(([slug, ids]) => {
    const [id] = ids;
    return id && ids.size === 1 && slugsById.get(id)?.size === 1 ? [[slug, id]] : [];
  }));
}

function references(entity: Row, property: string): string[] {
  return [...new Set(preferred(statements(entity, property)).map(claim => row(value(claim))['id']).filter(
    (id): id is string => typeof id === 'string' && entityId.test(id)))];
}

function english(entity: Row, property: 'labels' | 'descriptions'): string | undefined {
  return text(row(row(entity[property])['en'])['value']);
}

function displayLabel(entity: Row): string | undefined {
  return english(entity, 'labels') ?? text(row(row(entity['labels'])['mul'])['value']);
}

function employeeCount(entity: Row): { amount: number; asOf: string } | undefined {
  const values = statements(entity, 'P1128').flatMap(claim => {
    const amount = text(row(value(claim))['amount']);
    const dates = rows(row(claim['qualifiers'])['P585']);
    const time = text(row(row(dates[0]?.['datavalue'])['value'])['time']);
    const asOf = time?.match(/^\+(\d{4}-(?:0[0-9]|1[0-2])-(?:[0-2][0-9]|3[01]))T/)?.[1];
    const precision = row(row(dates[0]?.['datavalue'])['value'])['precision'];
    if (!amount || !/^\+\d+$/.test(amount) || !Number.isSafeInteger(Number(amount)) || !asOf ||
      typeof precision !== 'number' || precision < 9 || dates.length !== 1) return [];
    return [{ amount: Number(amount), asOf, precision }];
  }).sort((a, b) => b.asOf.localeCompare(a.asOf));
  const latest = values[0];
  if (!latest || values.some(entry => entry.asOf === latest.asOf && entry.amount !== latest.amount)) return undefined;
  return { amount: latest.amount, asOf: latest.asOf.slice(0, latest.precision === 9 ? 4 : latest.precision === 10 ? 7 : 10) };
}

function company(entity: Row, labels: Map<string, string>, slug: string, companyId?: string): Row | undefined {
  const name = displayLabel(entity);
  if (!name) return undefined;
  const description = english(entity, 'descriptions');
  const website = preferred(statements(entity, 'P856')).map(value).filter((entry): entry is string =>
    typeof entry === 'string' && /^https?:\/\//i.test(entry)).sort((left, right) => left.length - right.length)[0];
  const year = preferred(statements(entity, 'P571')).map(claim => text(row(value(claim))['time'])?.match(/^\+(\d{4})-/)?.[1]);
  const industries = references(entity, 'P452').flatMap(id => labels.get(id) ?? []);
  const headquarters = references(entity, 'P159').flatMap(id => labels.get(id) ?? []);
  const employees = employeeCount(entity);
  return {
    basic_info: { name, linkedin_url: `https://www.linkedin.com/company/${encodeURIComponent(slug)}/`, public_identifier: slug,
      ...(companyId ? { company_id: companyId } : {}),
      ...(description ? { description } : {}), ...(website ? { website } : {}),
      ...(year.length === 1 && year[0] ? { founded_year: Number(year[0]) } : {}), ...(industries.length ? { industries } : {}) },
    ...(headquarters.length === 1 ? { locations: { headquarters: { address: headquarters[0] } } } : {}),
    ...(employees ? { stats: { employee_count: employees.amount } } : {}),
  };
}

export function createWikidataCompany(contact: string, fetchWikidata: typeof fetch = fetch) {
  const get = transport(contact, fetchWikidata);
  const action = (params: Record<string, string>) => get(actionApi, {
    format: 'json', formatversion: '2', ...(fetchWikidata === fetch ? { maxlag: '5' } : {}), ...params,
  });
  async function search(keyword: string) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,&'’+_-]{0,119}$/u.test(keyword)) {
      throw new ActorError('INVALID_INPUT', 'Use a company keyword or phrase of up to 120 characters for Wikidata.');
    }
    const { data } = await action({ action: 'query', list: 'search', srnamespace: '0', srprop: '', srlimit: String(scope),
      srsearch: `inlabel:"${keyword}" haswbstatement:P4264` });
    const hits = row(data['query'])['search'];
    if (!Array.isArray(hits)) throw badResponse();
    return rows(hits).flatMap(hit => typeof hit['title'] === 'string' && entityId.test(hit['title']) ? [hit['title']] : []);
  }

  async function resolve(ids: string[], kind: 'slug' | 'numeric' | 'name' = 'slug'): Promise<Map<string, Set<string>>> {
    const matches = new Map<string, Set<string>>();
    if (!ids.length) return matches;
    const bindingName = kind === 'numeric' ? 'id' : kind;
    const relation = kind === 'numeric'
      ? '?statement pq:P14756 ?id; ps:P4264 ?slug; wikibase:rank ?rank . ?item p:P4264 ?statement . '
        + 'FILTER(?rank != wikibase:DeprecatedRank) FILTER NOT EXISTS { ?statement pq:P582 ?end . }'
      : kind === 'name' ? '?item rdfs:label ?name; wdt:P4264 ?slug .' : '?item wdt:P4264 ?slug .';
    const maxPerBatch = kind === 'name' ? 15 : scope;
    const literalGroups = (group: readonly string[]) => group.flatMap(id => {
      const encoded = JSON.stringify(id);
      return kind === 'name' ? [`${encoded}@en`, `${encoded}@mul`] : [encoded];
    });
    const buildQuery = (group: readonly string[], limit: number) =>
      `SELECT DISTINCT ?${bindingName} ?item WHERE { VALUES ?${bindingName} { ${literalGroups(group).join(' ')} } ${relation} } LIMIT ${limit}`;

    const batches: string[][] = [];
    let current: string[] = [];
    for (const id of ids) {
      const candidate = [...current, id];
      const limit = Math.max(scope * 3, candidate.length * 4);
      if (current.length > 0 && (candidate.length > maxPerBatch ||
          encodeURIComponent(buildQuery(candidate, limit)).length > maxSparqlEncodedLength)) {
        batches.push(current);
        current = [id];
      } else {
        current = candidate;
      }
    }
    if (current.length) batches.push(current);

    for (const batch of batches) {
      const chunkLimit = Math.max(scope * 3, batch.length * 4);
      const { data } = await get(queryService, { query: buildQuery(batch, chunkLimit), format: 'json' });
      const result = row(data['results'])['bindings'];
      if (!Array.isArray(result) || result.length >= chunkLimit) throw badResponse();
      for (const binding of rows(result)) {
        const identifier = text(row(binding[bindingName])['value']);
        const id = text(row(binding['item'])['value'])?.match(/^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d*)$/)?.[1];
        if (!identifier || !id || !batch.includes(identifier)) throw badResponse();
        const found = matches.get(identifier) ?? new Set<string>();
        found.add(id);
        matches.set(identifier, found);
      }
    }
    return matches;
  }

  async function entities(ids: string[], props: string): Promise<{ entities: Row; retrievedAt: number }> {
    if (!ids.length) return { entities: {} as Row, retrievedAt: Date.now() };
    const combined: Row = {};
    let retrievedAt = Date.now();
    for (const group of chunks(ids, scope)) {
      const { data, retrievedAt: stamp } = await action({ action: 'wbgetentities', ids: group.join('|'), props, languages: 'en|mul' });
      if (!isRow(data['entities'])) throw badResponse();
      Object.assign(combined, data['entities']);
      retrievedAt = stamp;
    }
    return { entities: combined, retrievedAt };
  }

  return async (actorId: string, input: Row) => {
    const detail = actorId === wikidataCompanyDetailsActor;
    const selectors = detail ? input['identifier'] as string[] : [];
    const slugsBySelector = new Map<string, string>();
    const numericBySelector = new Map<string, string>();
    const namesBySelector = new Map<string, string>();
    const matches = new Map<string, Set<string>>();
    const numericMatches = new Map<string, Set<string>>();
    const nameMatches = new Map<string, Set<string>>();
    const validEntities = new Map<string, Row>();
    const labels = new Map<string, string>();
    let latestRetrievedAt = Date.now();
    let partialFailure: { code: string; message: string } | undefined;

    async function hydrateBatch(ids: string[]): Promise<void> {
      if (!ids.length) return;
      const data = await entities(ids, 'labels|descriptions|claims|info');
      latestRetrievedAt = data.retrievedAt;
      const batchValid = ids.map(id => row(data.entities[id])).filter(entry => typeof entry['id'] === 'string' && ids.includes(entry['id']) && linkedSlugs(entry).length);
      for (const entity of batchValid) validEntities.set(String(entity['id']), entity);
      if (!detail) {
        for (const entity of batchValid) {
          const itemId = String(entity['id']);
          for (const id of qualifiedCompanyIds(entity).values()) {
            const found = numericMatches.get(id) ?? new Set<string>();
            found.add(itemId);
            numericMatches.set(id, found);
          }
        }
      }
      const missingLabels = [...new Set(batchValid.flatMap(entry => [...references(entry, 'P452'), ...references(entry, 'P159')]))]
        .filter(id => !labels.has(id));
      if (!missingLabels.length) return;
      const related = await entities(missingLabels, 'labels');
      for (const id of missingLabels) {
        const label = displayLabel(row(related.entities[id]));
        if (label) labels.set(id, label);
      }
    }

    if (detail) {
      if (selectors.length > detailMaxIdentifiers) {
        throw new ActorError('INVALID_INPUT', `Use at most ${detailMaxIdentifiers} company identifiers per Wikidata run.`);
      }
      const keyGroups = new Map<string, string[]>();
      const candidates = new Map<string, string[]>();
      for (const selector of selectors) {
        const key = companyKey(selector);
        if (!key) throw new ActorError('INVALID_INPUT', 'Use a valid LinkedIn company URL or identifier.');
        const group = keyGroups.get(key) ?? [];
        group.push(selector);
        keyGroups.set(key, group);
        if (key.startsWith('id:')) {
          const numeric = key.slice('id:'.length);
          if (numericCompanyId.test(numeric)) numericBySelector.set(selector, numeric);
          continue;
        }
        const raw = selector.trim();
        const vanity = companySlug(raw);
        const exact = vanity ?? raw;
        if (!vanity && raw.length <= 120) namesBySelector.set(selector, raw.normalize('NFC'));
        const normalized = key.slice('company:'.length);
        const slugs = [...new Set([exact, normalized])].filter(slug => slugPattern.test(slug));
        if (slugs.length) candidates.set(selector, slugs);
      }
      if (!candidates.size && !numericBySelector.size && !namesBySelector.size) {
        throw new ActorError('WIKIDATA_UNSUPPORTED_IDENTIFIER', 'Use a LinkedIn company URL, vanity slug, numeric organization ID, or a company name up to 120 characters.');
      }

      // Stream batches of 50 unique company keys so partial progress survives late transient Wikimedia limits.
      const uniqueBatches = chunks([...keyGroups.values()], scope);
      let resolvedCount = 0;
      for (const [batchIndex, group] of uniqueBatches.entries()) {
        const batchSelectors = group.flat();
        const batchCandidates = batchSelectors.filter(selector => candidates.has(selector));
        const batchNumeric = [...new Set(batchSelectors.flatMap(selector => numericBySelector.get(selector) ?? []))].sort();
        const batchNames = [...new Set(batchSelectors.flatMap(selector => namesBySelector.get(selector) ?? []))].sort();
        const batchEntityIds = new Set<string>();
        try {
          const resolved = batchCandidates.length
            ? await resolve([...new Set(batchCandidates.flatMap(selector => candidates.get(selector)!))].sort())
            : new Map<string, Set<string>>();
          const unresolvedNames: string[] = [];
          for (const selector of batchCandidates) {
            const slug = candidates.get(selector)!.find(candidate => resolved.has(candidate));
            if (slug) {
              slugsBySelector.set(selector, slug);
              const foundIds = resolved.get(slug)!;
              matches.set(slug, foundIds);
              if (foundIds.size === 1) batchEntityIds.add([...foundIds][0]!);
            } else {
              const name = namesBySelector.get(selector);
              if (name) unresolvedNames.push(name);
            }
          }
          if (batchNumeric.length) {
            const foundNumeric = await resolve(batchNumeric, 'numeric');
            for (const [id, foundIds] of foundNumeric) {
              numericMatches.set(id, foundIds);
              if (foundIds.size === 1) batchEntityIds.add([...foundIds][0]!);
            }
          }
          const namesToQuery = batchCandidates.length ? [...new Set(unresolvedNames)].sort() : batchNames;
          if (namesToQuery.length) {
            const foundNames = await resolve(namesToQuery, 'name');
            for (const [name, foundIds] of foundNames) {
              nameMatches.set(name, foundIds);
              if (foundIds.size === 1) batchEntityIds.add([...foundIds][0]!);
            }
          }
          await hydrateBatch([...batchEntityIds]);
          resolvedCount += batchEntityIds.size;
        } catch (error) {
          const transient = error instanceof ActorError && ['WIKIDATA_RATE_LIMITED', 'WIKIDATA_UNAVAILABLE'].includes(error.code);
          if (!transient) throw error;
          if (batchEntityIds.size > 0 && validEntities.size === 0) {
            try {
              await hydrateBatch([...batchEntityIds]);
              resolvedCount += validEntities.size;
            } catch { /* Fall back to rethrowing if nothing could be hydrated. */ }
          }
          if (batchIndex === 0 && resolvedCount === 0 && validEntities.size === 0) throw error;
          partialFailure = { code: error.code, message: error.message };
          break;
        }
      }
    } else {
      if (text(input['location_ids'])?.trim() || text(input['industry_ids'])?.trim()) {
        throw new ActorError('WIKIDATA_UNSUPPORTED_FILTER', 'Wikidata does not support LinkedIn location or industry IDs.');
      }
      if (Number(input['page_number'] ?? 1) * Number(input['limit'] ?? scope) > scope) {
        throw new ActorError('WIKIDATA_SEARCH_WINDOW', 'Wikidata search is limited to the first 50 candidate records. Reduce the page number or page size.');
      }
      await hydrateBatch([...new Set(await search(String(input['keyword']).trim()))]);
    }

    const valid = [...validEntities.values()];
    const qualifiedIdsByItem = new Map(valid.map(entity => [String(entity['id']), qualifiedCompanyIds(entity)]));
    const retrievedAt = new Date(latestRetrievedAt).toISOString();
    const provenance: Row = {
      provider: wikidataCompanySource, origin: 'wikidata', license: 'CC0-1.0', retrieved_at: retrievedAt,
      ...(partialFailure ? { partial_batch_error: partialFailure } : {}),
    };
    const provenanceByUrl = new Map<string, Row>();
    const bySlug = new Map<string, Row>();
    const byNumericId = new Set<string>();
    const byName = new Set<string>();
    const companies: Row[] = [];
    for (const entity of valid) {
      const slugs = linkedSlugs(entity);
      const itemId = String(entity['id']);
      const label = displayLabel(entity);
      const labelMatches = label ? nameMatches.get(label) : undefined;
      const exactName = label && slugs.length === 1 && labelMatches?.size === 1 && labelMatches.has(itemId) ? label : undefined;
      const numericForSlug = new Map([...qualifiedIdsByItem.get(itemId)!].filter(([, id]) =>
        numericMatches.get(id)?.size === 1 && numericMatches.get(id)?.has(itemId)));
      const chosen = detail ? slugs.filter(slug => exactName || numericForSlug.has(slug) || (matches.get(slug)?.size === 1 && matches.get(slug)?.has(itemId)))
        : slugs.length === 1 ? slugs : [];
      for (const slug of chosen) {
        const numericId = numericForSlug.get(slug);
        const item = company(entity, labels, slug, numericId);
        if (!item) continue;
        const url = String(row(item['basic_info'])['linkedin_url']);
        const employees = employeeCount(entity);
        provenanceByUrl.set(url, { ...provenance, entity_id: entity['id'], entity_url: `https://www.wikidata.org/wiki/${entity['id']}`,
          identity_property: 'P4264', ...(numericId ? { numeric_identity_qualifier: 'P14756' } : {}),
          ...(exactName ? { identity_matched_by: 'exact_name' } : {}),
          ...(typeof entity['lastrevid'] === 'number' ? { revision_id: entity['lastrevid'] } : {}),
          ...(typeof entity['modified'] === 'string' ? { entity_modified_at: entity['modified'] } : {}),
          ...(employees ? { employee_count_as_of: employees.asOf } : {}) });
        bySlug.set(slug, item);
        if (numericId) byNumericId.add(numericId);
        if (exactName) byName.add(exactName);
        companies.push(item);
      }
    }
    const found = selectors.filter(selector => bySlug.has(slugsBySelector.get(selector) ?? '') ||
      byNumericId.has(numericBySelector.get(selector) ?? '') || byName.has(namesBySelector.get(selector) ?? ''));
    const resolvedSelectors = new Set(found);
    const missingIds = [...new Set(selectors.filter(selector => !resolvedSelectors.has(selector)))];
    if (detail && !found.length) throw new ActorError('WIKIDATA_NO_MATCH', 'No unambiguous Wikidata match was found for the supplied LinkedIn company identifiers.');
    return { actorInput: { ...input, ...(detail ? { identifier: found } : {}), sourceData: { companies } }, provenance, missingIds,
      provenanceForRow: (output: Row) => provenanceByUrl.get(String(output['linkedin_url'] ?? row(output['basic_info'])['linkedin_url'])) ?? provenance };
  };
}
