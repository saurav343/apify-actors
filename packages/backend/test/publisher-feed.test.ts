import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';

// Only the registered selectors are real. The records returned by the injected transport are controlled fixtures.
const registered = JSON.parse(readFileSync('audit/fixtures/registry.json', 'utf8')).tracks.authorized_real;
const job = String(registered.jobIdentifiers[0].url);
const secondJob = 'https://www.linkedin.com/jobs/view/9876543210987654321/';
const company = String(registered.companyIdentifiers[0].url);
const profile = String(registered.profileIdentifiers[0].url);
const secondProfile = String(registered.profileIdentifiers[1].url);
const post = String(registered.postIdentifiers[0].resolvedUrl);
const endpoint = 'https://publisher.example/jobs.json';
const respect = { acquire: true, display: true, retain: true, export: true, evidenceUrl: 'https://publisher.example/grant' };
const mapping = (publisherId: string, linkedinUrl: string) => ({ publisherId, linkedinUrl });

function dataset(actors: string[], mappings = [mapping('job-a', job), mapping('job-b', secondJob)]) {
  return { datasetId: 'test-feed', publisher: 'Controlled publisher fixture', endpoint, maxAgeSeconds: 3600, actors, mappings, permissions: respect };
}

function document(records: unknown[], publishedAt = new Date(Date.now() - 150).toISOString()) {
  return { version: 1, datasetId: 'test-feed', publishedAt, records };
}

const publishedJob = { ...mapping('job-a', job), fields: { job_info: { title: 'Fixture analyst', description: 'Verification fixture.' },
  company_info: { name: 'Fixture employer' }, salary_info: { min_salary: 0, currency_code: 'INR' }, apply_details: { total_applies: 50 } } };

async function withServer(options: Parameters<typeof createServer>[0], callback: (root: string) => Promise<void>) {
  const server = createServer(options).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await callback(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); }
  finally { await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done())); }
}

function run(root: string, actor: string, input: object, format = 'json') {
  return fetch(`${root}/api/actors/${actor}/run?format=${format}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
}

test('Job Details automatically uses the approved token-free feed and keeps bulk identities, missing rows and provenance', async () => {
  const actor = '15-job-detail';
  const fetchFeed = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(document([
    publishedJob,
    { ...mapping('job-b', secondJob), fields: { job_info: { title: 'Second fixture' } } },
  ])));
  await withServer({ publisherFeeds: [dataset([actor])], publisherFetch: fetchFeed }, async root => {
    const detail = await (await fetch(`${root}/api/actors/${actor}`)).json();
    expect(detail).toMatchObject({ liveAcquisition: 'CONFIGURED_UNVERIFIED', linkedinStatus: 'ADAPTER_NOT_IMPLEMENTED',
      sourceModes: ['authorized_json', 'independent_publisher_feed'] });
    expect(detail.inputSchema.properties).not.toHaveProperty('sourceProvider');
    expect(detail.outputSchema.properties).toHaveProperty('source_provenance');
    const result = await run(root, actor, { job_id: [job, '4474153170', secondJob] });
    expect(result.status).toBe(200);
    const output = await result.json();
    expect(output).toMatchObject({ source: 'independent_publisher_feed', rowCount: 2, missingIds: [], rows: [
      { job_id: '4474153170', job_input: job, job_info: { title: 'Fixture analyst', job_url: job }, salary_info: { min_salary: 0 },
        source_provenance: { origin: 'independent_publisher', dataset_id: 'test-feed', dataset_url: endpoint, permission_url: respect.evidenceUrl } },
      { job_id: '9876543210987654321', job_info: { title: 'Second fixture' } },
    ] });
    expect(output.rows[0]).not.toHaveProperty('apply_details');
    expect(fetchFeed).toHaveBeenCalledOnce();
    const [url, init] = fetchFeed.mock.calls[0]!;
    expect(url).toBe(endpoint);
    expect(init).toMatchObject({ redirect: 'error', headers: { Accept: 'application/json' } });
    fetchFeed.mockResolvedValueOnce(Response.json(document([publishedJob])));
    expect(await (await run(root, actor, { job_id: [job, secondJob] })).json()).toMatchObject({ rowCount: 1, missingIds: [secondJob] });
    const exported = await run(root, actor, { job_id: [job] }, 'csv');
    expect(exported.status).toBe(200);
    expect(await exported.text()).toContain('independent_publisher_feed');
  });
});

test('Publisher feed retains the established output structure for Company, Profile, Profile Batch, Profile Sections and Post Details', async () => {
  const cases = [
    { actors: ['02-company-detail'], url: company, input: { identifier: [company, registered.companyIdentifiers[0].slug] },
      fields: { basic_info: { name: 'Fixture company', company_id: 'invalid-untrusted-id' }, stats: { employee_count: 8 } },
      shape: { basic_info: { name: 'Fixture company', linkedin_url: company }, stats: { employee_count: 8 } } },
    { actors: ['13-post-detail'], url: post, input: { post_urls: [post] }, fields: { text: 'Fixture content' },
      shape: { post: { id: String(registered.postIdentifiers[0].postId), url: post, text: 'Fixture content' } } },
  ];
  for (const entry of cases) {
    const fetchFeed = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(document([{ ...mapping('src', entry.url), fields: entry.fields }])));
    await withServer({ publisherFeeds: [dataset(entry.actors, [mapping('src', entry.url)])], publisherFetch: fetchFeed }, async root => {
      const result = await run(root, entry.actors[0]!, entry.input);
      expect(await result.json()).toMatchObject({ rowCount: 1, rows: [entry.shape] });
    });
  }
  const actors = ['01-profile-detail', '05-profile-batch', '06-profile-full-sections'];
  const fetchFeed = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(document([
    { ...mapping('first', profile), fields: { basic_info: { first_name: 'Fixture', email: 'example@publisher.example' }, skills: [{ name: 'Fixture skill' }] } },
    { ...mapping('second', secondProfile), fields: { basic_info: { first_name: 'Second fixture' } } },
  ])));
  await withServer({ publisherFeeds: [dataset(actors, [mapping('first', profile), mapping('second', secondProfile)])], publisherFetch: fetchFeed }, async root => {
    const first = await (await run(root, actors[0]!, { username: profile })).json();
    expect(first.rows[0].basic_info).toMatchObject({ first_name: 'Fixture', profile_url: profile });
    expect(first.rows[0].basic_info).not.toHaveProperty('email');
    const batch = await (await run(root, actors[1]!, { usernames: [profile, secondProfile] })).json();
    expect(batch.rows[0]).toMatchObject({ totalProcessed: 2, totalFailed: 0 });
    const full = await (await run(root, actors[2]!, { usernames: [profile] })).json();
    expect(full.rows[0]).toMatchObject({ skills: [{ name: 'Fixture skill' }] });
  });
});

test('Scope, display-only export policy and activation are enforced before publisher transport', async () => {
  const actor = '15-job-detail';
  const fetchFeed = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(document([publishedJob])));
  const config = { ...dataset([actor]), permissions: { ...respect, export: false } };
  expect(() => createServer({ publisherFeeds: [{ ...config, endpoint: 'https://publisher.example/?token=bad' }] })).toThrow('endpoint');
  expect(() => createServer({ publisherFeeds: [config, config] })).toThrow('duplicate Actor');
  expect(() => createServer({ publisherFeeds: [config], host: '192.0.2.1' })).toThrow('loopback');
  await withServer({ publisherFeeds: [config], publisherFetch: fetchFeed }, async root => {
    const disabled = await run(root, actor, { job_id: [job] }, 'jsonl');
    expect(disabled.status).toBe(403);
    expect(await disabled.json()).toMatchObject({ error: { code: 'PUBLISHER_EXPORT_NOT_PERMITTED' } });
    const unmapped = await run(root, actor, { job_id: [job, '909'] });
    expect(unmapped.status).toBe(403);
    expect(await unmapped.json()).toMatchObject({ error: { code: 'PUBLISHER_IDENTIFIER_OUT_OF_SCOPE' } });
    const explicit = await run(root, actor, { job_id: [job], sourceData: { jobs: [] } }, 'jsonl');
    expect(explicit.status).toBe(200);
    expect(fetchFeed).not.toHaveBeenCalled();
    const allowed = await run(root, actor, { job_id: [job] });
    expect(await allowed.json()).toMatchObject({ displayOnly: true, rowCount: 1 });
  });
});

test('Publisher failures preserve observable freshness, identity and source authorization errors', async () => {
  const actor = '15-job-detail';
  const fetchFeed = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json(document([publishedJob], '2020-01-01T00:00:00Z')))
    .mockResolvedValueOnce(Response.json(document([{ ...publishedJob, linkedinUrl: secondJob }])))
    .mockResolvedValueOnce(Response.json(document([publishedJob, publishedJob])))
    .mockResolvedValueOnce(Response.json(document([])));
  await withServer({ publisherFeeds: [dataset([actor])], publisherFetch: fetchFeed }, async root => {
    for (const code of ['PUBLISHER_ACCESS_DENIED', 'PUBLISHER_SNAPSHOT_STALE', 'PUBLISHER_BAD_RESPONSE', 'PUBLISHER_BAD_RESPONSE', 'RECORD_NOT_FOUND']) {
      const result = await run(root, actor, { job_id: [job] });
      expect(result.ok).toBe(false);
      expect(await result.json()).toMatchObject({ error: { code } });
    }
  });
});
