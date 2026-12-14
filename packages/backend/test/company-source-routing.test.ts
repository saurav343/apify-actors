import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';

const actor = '02-company-detail';
const publisherUrl = 'https://www.linkedin.com/company/controlled-publisher/';
const wikidataUrl = 'https://www.linkedin.com/company/controlled-wikidata/';
const missingUrl = 'https://www.linkedin.com/company/controlled-no-match/';

async function withSources(restrict: boolean, perform: (run: (ids: string[], format?: string) => Promise<Response>,
  publisher: ReturnType<typeof vi.fn<typeof fetch>>, wikidata: ReturnType<typeof vi.fn<typeof fetch>>) => Promise<void>) {
  const publisher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({
    version: 1, datasetId: 'controlled', publishedAt: new Date().toISOString(), records: [{ publisherId: 'controlled',
      linkedinUrl: publisherUrl, fields: { basic_info: { name: 'Controlled publisher' } } }],
  }));
  const wikidata = vi.fn<typeof fetch>().mockImplementation(async (resource) => {
    const url = new URL(String(resource));
    if (url.hostname === 'query.wikidata.org') {
      const query = url.searchParams.get('query') ?? '';
      expect(query).not.toContain('controlled-publisher');
      return Response.json({ results: { bindings: query.includes('"controlled-wikidata"') ? [
        { slug: { value: 'controlled-wikidata' }, item: { value: 'http://www.wikidata.org/entity/Q987654321' } },
      ] : [] } });
    }
    return Response.json({ entities: { Q987654321: { id: 'Q987654321', lastrevid: 123, labels: { en: { value: 'Controlled Wikidata' } },
      claims: { P4264: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'controlled-wikidata' } } }] } } } });
  });
  const server = createServer({ wikidataContact: 'https://example.test/contact', wikidataFetch: wikidata, publisherFetch: publisher,
    publisherFeeds: [{ datasetId: 'controlled', endpoint: 'https://publisher.example.test/companies.json', publisher: 'Controlled publisher',
      maxAgeSeconds: 3600, actors: [actor], mappings: [{ publisherId: 'controlled', linkedinUrl: publisherUrl }],
      permissions: { acquire: true, display: true, retain: !restrict, export: !restrict, evidenceUrl: 'https://publisher.example.test/terms' } }],
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await perform((ids, format = 'json') => fetch(`${base}/api/actors/${actor}/run?format=${format}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: ids }),
    }), publisher, wikidata);
  } finally { await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done())); }
}

test('an unmapped company uses Wikidata and can be exported even when the publisher is display-only', async () => {
  await withSources(true, async (run, publisher, wikidata) => {
    const response = await run([wikidataUrl], 'csv');
    const body = await response.text();
    expect(response.status, body).toBe(200);
    expect(body).toContain('wikidata_company');
    expect(publisher).not.toHaveBeenCalled();
    expect(wikidata).toHaveBeenCalledTimes(2);
  });
});

test('mixed company runs preserve input order, per-row provenance and coverage gaps', async () => {
  await withSources(false, async (run, publisher, wikidata) => {
    const response = await run([wikidataUrl, publisherUrl, missingUrl]);
    const body = await response.json();
    expect(response.status, JSON.stringify(body)).toBe(200);
    expect(body).toMatchObject({ source: 'mixed_company_sources', missingIds: [missingUrl], rows: [
      { basic_info: { linkedin_url: wikidataUrl }, source_provenance: { provider: 'wikidata_company' } },
      { basic_info: { linkedin_url: publisherUrl }, source_provenance: { provider: 'independent_publisher_feed' } },
    ] });
    expect(publisher).toHaveBeenCalledOnce();
    expect(wikidata).toHaveBeenCalledTimes(2);
  });
});

test('mixed company results respect publisher retention and export permissions', async () => {
  await withSources(true, async (run, publisher, wikidata) => {
    const download = await run([publisherUrl, wikidataUrl], 'csv');
    expect(download.status).toBe(403);
    expect(await download.json()).toMatchObject({ error: { code: 'PUBLISHER_EXPORT_NOT_PERMITTED' } });
    expect(publisher).not.toHaveBeenCalled();
    expect(wikidata).not.toHaveBeenCalled();
    const display = await run([publisherUrl, wikidataUrl]);
    expect(await display.json()).toMatchObject({ source: 'mixed_company_sources', displayOnly: true, rowCount: 2 });
  });
});
