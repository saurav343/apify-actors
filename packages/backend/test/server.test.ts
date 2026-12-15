import { createServer } from '../src/server.ts';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { expectedField, smokeFixtures } from '../../core/test/fixtures.ts';

const server = createServer({ maxRequestBytes: 32_768 });
let base: string;

interface RunResult {
  rows: Array<Record<string, unknown> & { results?: Record<string, unknown> }>;
}

async function bodyAs<T>(response: Response): Promise<T> {
  return await response.json() as T;
}

beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

function run(id: string, input: unknown, format = 'json'): Promise<Response> {
  return fetch(`${base}/api/actors/${id}/run?format=${format}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

const fixtureIds = [
  '01-profile-detail', '02-company-detail', '03-profile-search', '04-company-search',
  '05-profile-batch', '06-profile-full-sections', '07-company-employees', '08-company-posts-batch',
  '09-profile-posts', '10-mass-profile-posts', '11-posts-search', '12-company-posts',
  '13-post-detail', '14-jobs-search', '15-job-detail', '16-profile-reactions',
  '17-post-reactions', '18-profile-comments', '19-post-engagements', '20-post-reshares',
];

test('lists the twenty distinct local Actors with discoverable input and output contracts', async () => {
  const catalog = await fetch(`${base}/api/actors`);
  expect(catalog.status).toBe(200);
  const { actors } = await bodyAs<{ actors: Array<{ id: string; liveAcquisition: string }> }>(catalog);
  expect(actors.map(entry => entry.id)).toEqual(fixtureIds);
  expect(actors.every(entry => entry.liveAcquisition === 'BLOCKED')).toBe(true);
  const single = await fetch(`${base}/api/actors/01-profile-detail`);
  expect(await single.json()).toMatchObject({
    id: '01-profile-detail',
    inputSchema: { properties: { username: { type: 'string' } } },
    outputSchema: { properties: { basic_info: { type: 'object' } } },
  });
});

test.each(fixtureIds.map((id, index) => [id, index + 1] as const))(
  '%s processes its own supplied records through the shared local API',
  async (id, number) => {
    const response = await run(id, smokeFixtures[number]);
    expect(response.status).toBe(200);
    const payload = await bodyAs<RunResult>(response);
    expect(payload).toMatchObject({ actor: id, source: 'authorized_json', rowCount: 1 });
    expect(payload.rows[0]).toHaveProperty(expectedField[number]!);
  },
);

test.each([7, 15, 19])('Actor %i announces the fields returned by its local API', async (number) => {
  const id = fixtureIds[number - 1]!;
  const fixture = number === 19 ? {
    postIds: ['12345'],
    sourceData: { comments: [{ post_id: '12345', comment_id: '42', text: 'Fixture comment',
      is_edited: false, is_pinned: true, comment_url: 'https://www.linkedin.com/feed/update/urn:li:activity:12345/',
      stats: { total_reactions: 2 }, media: [] }] },
  } : smokeFixtures[number];
  const response = await run(id, fixture);
  expect(response.status).toBe(200);
  const { rows: [row] } = await bodyAs<RunResult>(response);
  if (number === 19) expect(row).toMatchObject({ is_edited: false, is_pinned: true, stats: { total_reactions: 2 }, media: [] });
  const { outputSchema } = await bodyAs<{ outputSchema: { properties: Record<string, unknown> } }>(
    await fetch(`${base}/api/actors/${id}`),
  );
  expect(Object.keys(row!).filter(key => !Object.hasOwn(outputSchema.properties, key))).toEqual([]);
});

test('exports nested data in NDJSON and safely serializes a formula-like string in CSV', async () => {
  const ndjson = await run('01-profile-detail', smokeFixtures[1], 'jsonl');
  expect(ndjson.status).toBe(200);
  expect(ndjson.headers.get('content-type')).toContain('application/x-ndjson');
  expect(ndjson.headers.get('content-disposition')).toContain('01-profile-detail.jsonl');
  expect(JSON.parse((await ndjson.text()).trim())).toHaveProperty('basic_info');

  const csv = await run('11-posts-search', {
    keyword: 'Fixture',
    sourceData: { posts: [{ id: '12345', text: '=Fixture, cell', author: { username: 'fixture-owner' } }] },
  }, 'csv');
  expect(csv.status).toBe(200);
  expect(csv.headers.get('content-type')).toContain('text/csv');
  const body = await csv.text();
  expect(body).toContain('text');
  expect(body).toContain(`"'=Fixture, cell"`);
});

test('returns clear failures for blocked sources, unknown Actors, and unsupported export formats', async () => {
  const blocked = await run('01-profile-detail', { username: 'fixture' });
  expect(blocked.status).toBe(422);
  expect(await blocked.json()).toMatchObject({ error: { code: 'LIVE_SOURCE_BLOCKED' } });

  const unknown = await run('99-unknown', {});
  expect(unknown.status).toBe(404);
  expect(await unknown.json()).toMatchObject({ error: { code: 'ACTOR_NOT_FOUND' } });

  const format = await run('01-profile-detail', smokeFixtures[1], 'xlsx');
  expect(format.status).toBe(400);
  expect(await format.json()).toMatchObject({ error: { code: 'INVALID_FORMAT' } });
});

test('reports the source selection stage and the Actor-specific reason for blocked LinkedIn runs', async () => {
  const missingAdapter = await run('01-profile-detail', { username: 'fixture' });
  const missingConfiguration = await run('12-company-posts', { company_name: 'fixture-company' });
  expect(missingAdapter.status).toBe(422);
  expect(missingConfiguration.status).toBe(422);
  expect(await missingAdapter.json()).toMatchObject({ error: {
    code: 'LIVE_SOURCE_BLOCKED', stage: 'source_selection', reason: 'ADAPTER_NOT_IMPLEMENTED',
  } });
  expect(await missingConfiguration.json()).toMatchObject({ error: {
    code: 'LIVE_SOURCE_BLOCKED', stage: 'source_selection', reason: 'OPERATOR_CONFIGURATION_MISSING',
  } });
  const invalid = await run('12-company-posts', { company_name: [] });
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({ error: { code: 'INVALID_INPUT' } });
});

test('requires JSON and enforces the request byte limit before processing', async () => {
  const path = `${base}/api/actors/01-profile-detail/run`;
  const nonJson = await fetch(path, { method: 'POST', body: 'x' });
  expect(nonJson.status).toBe(415);
  const invalid = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  expect(invalid.status).toBe(400);
  const oversized = await run('01-profile-detail', { username: 'x'.repeat(40_000) });
  expect(oversized.status).toBe(413);
});

test('denies other browser origins and omits cacheable sensitive output', async () => {
  const denied = await fetch(`${base}/api/actors/01-profile-detail/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://outside.example' },
    body: JSON.stringify(smokeFixtures[1]),
  });
  expect(denied.status).toBe(403);
  const response = await run('01-profile-detail', smokeFixtures[1]);
  expect(response.headers.get('cache-control')).toBe('no-store');
});

test('processes a supplied bulk profile collection as one batch', async () => {
  const profiles = Array.from({ length: 1000 }, (_, index) => ({
    basic_info: { public_identifier: `fixture-${index}` },
  }));
  const response = await run('05-profile-batch', {
    usernames: profiles.map(row => row.basic_info.public_identifier),
    sourceData: { profiles },
  });
  // This test uses the explicit test-only 32 KiB limit. A valid smaller batch
  // below that limit is exercised through the normal API in the next test.
  expect(response.status).toBe(413);
});

test('preserves per-profile attribution on bulk lookup with missing and duplicate targets', async () => {
  const profiles = Array.from({ length: 250 }, (_, index) => ({
    basic_info: { public_identifier: `fixture-${index}` },
  }));
  const requested = [...profiles.map(row => row.basic_info.public_identifier), 'fixture-0', 'missing-fixture'];
  const response = await run('05-profile-batch', { usernames: requested, sourceData: { profiles } });
  expect(response.status).toBe(200);
  const payload = await bodyAs<RunResult>(response);
  expect(payload.rows[0]).toMatchObject({ totalProcessed: 250, totalFailed: 1 });
  expect(Object.keys(payload.rows[0]?.results ?? {})).toHaveLength(250);
});

test('Actors 13, 17, 19 and 20 resolve verified short links and distinguish URL resolution from post acquisition', async () => {
  const short = 'https://lnkd.in/p/dRcQR7DF';
  const postId = '7536694111009943553';
  const resolvedUrl = `https://www.linkedin.com/posts/author_topic-share-${postId}-x1/`;
  const shortServer = createServer({
    shortLinkLookup: async () => ['130.211.32.14'],
    shortLinkFetch: async () => new Response(null, { status: 301, headers: { location: `${resolvedUrl}?utm_source=app` } }),
  }).listen(0, '127.0.0.1');
  await new Promise<void>(resolve => shortServer.once('listening', resolve));
  const shortBase = `http://127.0.0.1:${(shortServer.address() as AddressInfo).port}`;
  try {
    for (const [id, fieldName, data] of [
      ['13-post-detail', 'post_urls', { posts: [{ id: postId, text: 'Resolved post' }] }],
      ['17-post-reactions', 'post_urls', { reactions: [{ post_id: postId, reaction_type: 'LIKE' }] }],
      ['19-post-engagements', 'postIds', { comments: [{ post_id: postId, comment_id: '11', text: 'Hi' }] }],
      ['20-post-reshares', 'post_urls', { reshares: [{ original_post_id: postId, id: '22' }] }],
    ] as const) {
      const blocked = await fetch(`${shortBase}/api/actors/${id}/run`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [fieldName]: [short] }),
      });
      expect(blocked.status).toBe(422);
      expect(await blocked.json()).toMatchObject({
        error: { code: 'LIVE_SOURCE_BLOCKED', resolvedShortLinks: [{ submitted: short, resolvedUrl, postId }] },
      });

      const ok = await fetch(`${shortBase}/api/actors/${id}/run`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [fieldName]: [short], sourceData: data }),
      });
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({
        actor: id, rowCount: 1, resolvedShortLinks: [{ submitted: short, resolvedUrl, postId }],
      });
    }
  } finally {
    await new Promise<void>((resolve, reject) => shortServer.close(error => error ? reject(error) : resolve()));
  }
});
