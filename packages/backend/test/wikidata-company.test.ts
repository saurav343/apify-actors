import { expect, test, vi } from 'vitest';
import { execute } from '@linkedin-actors/core';
import { definition as companyDetail } from '../../../actors/02-company-detail/actor.ts';
import { definition as companySearch } from '../../../actors/04-company-search/actor.ts';
import { createWikidataCompany } from '../src/wikidata-company.ts';

const contact = 'https://project.example/contact';
const selector = { identifier: ['https://www.linkedin.com/company/example-organization/'] };

test('Wikidata rejects unsupported LinkedIn taxonomy and oversized requests before contacting Wikimedia', async () => {
  const upstream = vi.fn<typeof fetch>();
  const acquire = createWikidataCompany(contact, upstream);
  await expect(acquire('04-company-search', { keyword: 'example', location_ids: '103644278' }))
    .rejects.toMatchObject({ code: 'WIKIDATA_UNSUPPORTED_FILTER' });
  await expect(acquire('04-company-search', { keyword: 'example', page_number: 2, limit: 50 }))
    .rejects.toMatchObject({ code: 'WIKIDATA_SEARCH_WINDOW' });
  await expect(acquire('02-company-detail', { identifier: Array(1001).fill(selector.identifier[0]) }))
    .rejects.toMatchObject({ code: 'INVALID_INPUT' });
  expect(upstream).not.toHaveBeenCalled();
});

test('Wikidata batches >50 distinct identifiers, deduplicates aliases, hydrates all labels and preserves partial failures', async () => {
  const identifiers = Array.from({ length: 55 }, (_, index) => `controlled-org-${index + 1}`);
  const withDuplicates = [...identifiers, 'https://www.linkedin.com/company/controlled-org-1/home/'];
  const entityIdOf = (index: number) => `Q${1000 + index}`;
  const sparqlCalls: string[] = [];
  const wbCalls: string[][] = [];
  const upstream = vi.fn<typeof fetch>().mockImplementation(async resource => {
    const url = new URL(String(resource));
    if (url.hostname === 'query.wikidata.org') {
      const query = url.searchParams.get('query') ?? '';
      sparqlCalls.push(query);
      if (sparqlCalls.length === 2) return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
      const bindings = identifiers.slice(0, 50).map((slug, index) => ({
        slug: { value: slug },
        item: { value: `http://www.wikidata.org/entity/${entityIdOf(index + 1)}` },
      }));
      return Response.json({ results: { bindings } });
    }
    const ids = (url.searchParams.get('ids') ?? '').split('|').filter(Boolean);
    wbCalls.push(ids);
    const props = url.searchParams.get('props') ?? '';
    if (props === 'labels') {
      return Response.json({ entities: Object.fromEntries(ids.map(id => [id, { id, labels: { en: { value: `Industry ${id}` } } }])) });
    }
    const entities = Object.fromEntries(ids.map(id => {
      const index = Number(id.slice(1)) - 1000;
      const slug = `controlled-org-${index}`;
      return [id, {
        id,
        labels: { en: { value: `Company ${index}` } },
        claims: {
          P4264: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: slug } } }],
          P452: [
            { rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: { id: `Q9${String(index).padStart(3, '0')}` } } } },
            { rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: { id: `Q8${String(index).padStart(3, '0')}` } } } },
          ],
        },
      }];
    }));
    return Response.json({ entities });
  });
  const acquire = createWikidataCompany(contact, upstream);
  const result = await acquire('02-company-detail', { identifier: withDuplicates });
  const { rows } = execute(companyDetail, result.actorInput);
  expect(sparqlCalls).toHaveLength(2);
  expect(wbCalls).toHaveLength(3);
  expect(rows).toHaveLength(50);
  expect(rows[49]).toMatchObject({ basic_info: { name: 'Company 50', industries: ['Industry Q9050', 'Industry Q8050'] } });
  expect(result.missingIds).toEqual(identifiers.slice(50));
  expect(result.provenance).toMatchObject({ partial_batch_error: { code: 'WIKIDATA_RATE_LIMITED' } });
});

test('Wikidata distinguishes upstream rate limiting from a missing result and pauses subsequent requests', async () => {
  const upstream = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '60' } }));
  const acquire = createWikidataCompany(contact, upstream);
  await expect(acquire('02-company-detail', selector)).rejects.toMatchObject({ code: 'WIKIDATA_RATE_LIMITED' });
  await expect(acquire('04-company-search', { keyword: 'example' })).rejects.toMatchObject({ code: 'WIKIDATA_RATE_LIMITED' });
  expect(upstream).toHaveBeenCalledOnce();
  expect(upstream).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/query\.wikidata\.org\/sparql\?/),
    expect.objectContaining({ redirect: 'error', headers: expect.objectContaining({ 'User-Agent': expect.stringContaining(contact) }) }));
});

test('Wikidata preserves case-sensitive company claims and accepts the language-neutral label', async () => {
  const slug = 'Controlled-Org-123';
  const id = 'Q987654321';
  const companyUrl = `https://www.linkedin.com/company/${slug}/`;
  const code = vi.fn<typeof fetch>().mockImplementation(async resource => {
    const url = new URL(String(resource));
    if (url.hostname === 'query.wikidata.org') {
      expect(url.searchParams.get('query')).toContain(`"${slug}"`);
      return Response.json({ results: { bindings: [{ slug: { value: slug }, item: { value: `http://www.wikidata.org/entity/${id}` } }] } });
    }
    expect(url.searchParams.get('languages')).toBe('en|mul');
    return Response.json({ entities: { [id]: { id, labels: { mul: { value: 'Controlled organization' } },
      claims: { P4264: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: slug } } }] } } } });
  });
  const acquire = createWikidataCompany(contact, code);
  await expect(acquire('02-company-detail', { identifier: [companyUrl] })).resolves.toMatchObject({
    actorInput: { identifier: [companyUrl], sourceData: { companies: [{ basic_info: { name: 'Controlled organization', linkedin_url: companyUrl } }] } },
    missingIds: [],
  });
});

test('numeric company selectors require the same active qualifier in both Wikidata responses', async () => {
  const numericId = '9087654321000012345';
  const slug = 'controlled-organization';
  const entity = 'Q987654321';
  const companyUrl = `https://www.linkedin.com/company/${slug}/`;
  let qualifiedId = numericId;
  const upstream = vi.fn<typeof fetch>().mockImplementation(async resource => {
    const url = new URL(String(resource));
    if (url.hostname === 'query.wikidata.org') {
      const query = url.searchParams.get('query') ?? '';
      const numeric = query.includes('pq:P14756');
      if (numeric) expect(query).toContain(`"${numericId}"`);
      return Response.json({ results: { bindings: [{ [numeric ? 'id' : 'slug']: { value: numeric ? numericId : slug },
        item: { value: `http://www.wikidata.org/entity/${entity}` } }] } });
    }
    return Response.json({ entities: { [entity]: { id: entity, labels: { en: { value: 'Controlled organization' } }, claims: {
      P4264: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: slug } }, qualifiers: {
        P14756: [{ snaktype: 'value', datavalue: { value: qualifiedId } }],
      } }],
    } } } });
  });
  const input = { identifier: [`https://www.linkedin.com/company/${numericId}/`, `urn:li:organization:${numericId}`, companyUrl] };
  const acquire = createWikidataCompany(contact, upstream);
  const result = await acquire('02-company-detail', input);
  expect(result).toMatchObject({ actorInput: { identifier: input.identifier, sourceData: { companies: [
    { basic_info: { linkedin_url: companyUrl, company_id: numericId } },
  ] } }, missingIds: [] });
  expect(result.provenanceForRow({ basic_info: { linkedin_url: companyUrl } })).toMatchObject({ numeric_identity_qualifier: 'P14756' });
  qualifiedId = '9087654321000012346';
  const mismatch = createWikidataCompany(contact, upstream);
  await expect(mismatch('02-company-detail', { identifier: [input.identifier[0]!] })).rejects.toMatchObject({ code: 'WIKIDATA_NO_MATCH' });
});

test('company search preserves an active numeric qualifier as a string and omits conflicting or ended identifiers', async () => {
  const numeric = '9087654321000012345';
  const duplicate = '9087654321000012346';
  const qualifier = (id: string) => [{ snaktype: 'value', datavalue: { value: id } }];
  const entity = (id: string, slug: string, companyId: string, ended = false) => ({
    id, labels: { en: { value: `Controlled ${slug}` } }, claims: {
      P4264: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: slug } }, qualifiers: {
        P14756: qualifier(companyId), ...(ended ? { P582: [{ snaktype: 'value' }] } : {}),
      } }, ...(ended ? [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: slug } } }] : [])],
    },
  });
  const entities = {
    Q1: entity('Q1', 'unique', numeric),
    Q2: entity('Q2', 'duplicate-first', duplicate),
    Q3: entity('Q3', 'duplicate-second', duplicate),
    Q4: entity('Q4', 'ended', numeric, true),
  };
  const upstream = vi.fn<typeof fetch>().mockImplementation(async resource => {
    const url = new URL(String(resource));
    expect(url.hostname).toBe('www.wikidata.org');
    return url.searchParams.get('action') === 'query'
      ? Response.json({ query: { search: Object.keys(entities).map(title => ({ title })) } })
      : Response.json({ entities });
  });
  const result = await createWikidataCompany(contact, upstream)(companySearch.id, { keyword: 'Controlled' });
  const { rows } = execute(companySearch, result.actorInput);
  expect(rows.map(entry => [entry['public_identifier'], entry['company_id']])).toEqual([
    ['unique', numeric], ['duplicate-first', undefined], ['duplicate-second', undefined], ['ended', undefined],
  ]);
  expect(result.provenanceForRow(rows[0]!)).toMatchObject({ origin: 'wikidata', numeric_identity_qualifier: 'P14756' });
  expect(result.provenanceForRow(rows[1]!)).not.toHaveProperty('numeric_identity_qualifier');
  expect(upstream).toHaveBeenCalledTimes(2);
});

test('company detail resolves only unique exact names confirmed by the hydrated item', async () => {
  const name = 'Controlled Company';
  const ambiguous = 'Shared Label';
  const stale = 'Superseded Label';
  const slug = 'controlled-company';
  const companyUrl = `https://www.linkedin.com/company/${slug}/`;
  const binding = (label: string, id: string) => ({ name: { value: label }, item: { value: `http://www.wikidata.org/entity/${id}` } });
  const entity = (id: string, display: string, vanity: string) => ({ id, labels: { mul: { value: display } }, claims: {
    P4264: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: vanity } } }],
  } });
  const upstream = vi.fn<typeof fetch>().mockImplementation(async resource => {
    const url = new URL(String(resource));
    if (url.hostname === 'query.wikidata.org') {
      const query = url.searchParams.get('query') ?? '';
      expect(query).toContain(`"${name}"@mul`);
      return Response.json({ results: { bindings: [binding(name, 'Q1'), binding(ambiguous, 'Q2'),
        binding(ambiguous, 'Q3'), binding(stale, 'Q4')] } });
    }
    expect(url.searchParams.get('ids')?.split('|').sort()).toEqual(['Q1', 'Q4']);
    return Response.json({ entities: { Q1: entity('Q1', name, slug), Q4: entity('Q4', 'Current Label', 'current-label') } });
  });
  const result = await createWikidataCompany(contact, upstream)(companyDetail.id, { identifier: [name, ambiguous, stale] });
  const { rows } = execute(companyDetail, result.actorInput);
  expect(rows).toEqual([{ basic_info: { name, linkedin_url: companyUrl, public_identifier: slug } }]);
  expect(result.missingIds).toEqual([ambiguous, stale]);
  expect(result.provenanceForRow(rows[0]!)).toMatchObject({ entity_id: 'Q1', identity_property: 'P4264', identity_matched_by: 'exact_name' });
});
