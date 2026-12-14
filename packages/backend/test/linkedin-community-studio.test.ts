import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, test, vi } from 'vitest';
import { definition as companyPosts } from '../../../actors/12-company-posts/actor.ts';
import { createServer } from '../src/server.ts';

const route = '/api/actors/12-company-posts/run';
const page = 'https://www.linkedin.com/company/test-page/';
const admin = { organization: 'urn:li:organization:123456', role: 'ADMINISTRATOR', state: 'APPROVED' };
const post = {
  id: 'urn:li:share:8900000000000000001', author: admin.organization, lifecycleState: 'PUBLISHED',
  visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED' },
  commentary: 'Controlled upstream fixture', publishedAt: 1710000000000,
};
const listing = (elements: object[], links: object[] = []) => Response.json({ elements, paging: { links } });
const pageIdentity = { id: 123456, vanityName: 'test-page' };
const accessToken = 'test-operator-secret';

function managedFetch() {
  return vi.fn<typeof fetch>().mockResolvedValueOnce(listing([pageIdentity])).mockResolvedValueOnce(listing([admin]))
    .mockResolvedValueOnce(Response.json(pageIdentity));
}

async function withServer(options: Parameters<typeof createServer>[0], callback: (root: string) => Promise<void>) {
  const server = createServer(options).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await callback(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

function submit(root: string, input: object, path = route) {
  return fetch(root + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
}

test('Actor 12 resolves a selectors-only Studio request through the configured Community adapter', async () => {
  const fetchApi = managedFetch().mockResolvedValueOnce(listing([post], [{ rel: 'next', href: '/rest/posts?start=6' }]));
  await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
    const response = await submit(root, { company_name: page, limit: 3, page_number: 2 });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const result = await response.json();
    expect(result).toMatchObject({ source: 'linkedin_community_management', displayOnly: true, rowCount: 1, rows: [{
      urn: post.id, text: post.commentary, posted_at: '2024-03-09T16:00:00.000Z', author: { urn: post.author },
      source_provenance: { organization: post.author, page, requestedOffset: 3, nextOffset: 6 },
    }] });
    expect(JSON.stringify(result)).not.toContain(accessToken);
    expect(fetchApi).toHaveBeenCalledTimes(4);
    const [url, init] = fetchApi.mock.calls[3]!;
    expect(new URL(String(url)).searchParams.get('start')).toBe('3');
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${accessToken}`);
  });
});

test('Studio accepts the documented organizationTarget on a roleAssignee finder result', async () => {
  const fetchApi = vi.fn<typeof fetch>().mockResolvedValueOnce(listing([pageIdentity]))
    .mockResolvedValueOnce(listing([{ organizationTarget: admin.organization, state: 'APPROVED', role: 'ADMINISTRATOR' }]))
    .mockResolvedValueOnce(Response.json(pageIdentity)).mockResolvedValueOnce(listing([post]));
  await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
    const response = await submit(root, { company_name: page });
    expect(await response.json()).toMatchObject({ rows: [{ urn: post.id }] });
    expect(fetchApi).toHaveBeenCalledTimes(4);
  });
});

test('Studio distinguishes the default source gate from a missing operator token and unsupported Actors', async () => {
  const fetchApi = vi.fn<typeof fetch>();
  await withServer({ linkedinCommunityFetch: fetchApi }, async root => {
    const catalog = await (await fetch(`${root}/api/actors/12-company-posts`)).json();
    expect(catalog).toMatchObject({ liveAcquisition: 'BLOCKED', linkedinStatus: 'OPERATOR_CONFIGURATION_MISSING' });
    expect(await (await submit(root, { company_name: page })).json()).toMatchObject({ error: {
      code: 'LIVE_SOURCE_BLOCKED', message: 'This Actor has no active LinkedIn source configured on the backend.',
    } });
  });
  await withServer({ linkedinCommunity: { page }, linkedinCommunityFetch: fetchApi }, async root => {
    const detail = await (await fetch(`${root}/api/actors/13-post-detail`)).json();
    expect(detail).toMatchObject({ liveAcquisition: 'BLOCKED', linkedinStatus: 'ADAPTER_NOT_IMPLEMENTED' });
    expect(await (await submit(root, { company_name: page })).json()).toMatchObject({ error: { code: 'LINKEDIN_TOKEN_MISSING' } });
  });
  expect(fetchApi).not.toHaveBeenCalled();
});

test('Managed activation validates selectors and blocks downloads before any calls while preserving offline inputs', async () => {
  const fetchApi = vi.fn<typeof fetch>();
  await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
    const catalog = await (await fetch(`${root}/api/actors/12-company-posts`)).json();
    expect(catalog).toMatchObject({ liveAcquisition: 'CONFIGURED_UNVERIFIED', sourceModes: expect.arrayContaining(['linkedin_community_management']) });
    expect(catalog.inputSchema.properties).not.toHaveProperty('sourceProvider');
    for (const [input, path, status, code] of [
      [{ company_name: 'other-page' }, route, 403, 'LINKEDIN_PAGE_OUT_OF_SCOPE'],
      [{ company_name: page, sort: 'top' }, route, 400, 'INVALID_INPUT'],
      [{ company_name: page, limit: 0 }, route, 400, 'INVALID_INPUT'],
      [{ company_name: page, accessToken: 'caller-token' }, route, 400, 'INVALID_INPUT'],
      [{ company_name: page }, `${route}?format=csv`, 403, 'LINKEDIN_EXPORT_NOT_PERMITTED'],
      [{ company_name: page }, `${route}?format=jsonl`, 403, 'LINKEDIN_EXPORT_NOT_PERMITTED'],
    ] as const) {
      const response = await submit(root, input, path);
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ error: { code } });
    }
    const offline = await submit(root, { company_name: 'other-page', sourceData: { posts: [] } });
    expect(await offline.json()).toMatchObject({ source: 'authorized_json', rowCount: 0 });
  });
  expect(fetchApi).not.toHaveBeenCalled();
  expect(() => createServer({ host: '192.168.2.1', linkedinCommunity: { page, accessToken } })).toThrow(/loopback/);
});

test.each([
  [401, 502, 'LINKEDIN_TOKEN_REJECTED'], [403, 403, 'LINKEDIN_PERMISSION_DENIED'], [429, 503, 'LINKEDIN_RATE_LIMITED'],
  [503, 503, 'LINKEDIN_HTTP_ERROR'],
])('Studio preserves upstream HTTP %i as a distinct source failure', async (upstreamStatus, status, code) => {
  const fetchApi = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('upstream private body', { status: upstreamStatus }));
  await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
    const response = await submit(root, { company_name: page });
    expect(response.status).toBe(status);
    const result = await response.json();
    expect(result).toMatchObject({ error: { code, upstreamStatus } });
    expect(JSON.stringify(result)).not.toContain('upstream private body');
  });
  expect(fetchApi).toHaveBeenCalledOnce();
});

test('Studio separates network failure, unconfirmed role, parsing and normalization failures', async () => {
  const failureCases = [
    [vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('upstream internal detail')), 'LINKEDIN_UNREACHABLE'],
    [vi.fn<typeof fetch>().mockResolvedValueOnce(listing([pageIdentity])).mockResolvedValueOnce(listing([])), 'PAGE_ROLE_UNCONFIRMED'],
    [vi.fn<typeof fetch>().mockResolvedValueOnce(listing([pageIdentity]))
      .mockResolvedValueOnce(listing([{ ...admin, organizationTarget: 'urn:li:organization:9999' }])), 'PAGE_ROLE_UNCONFIRMED'],
    [managedFetch().mockResolvedValueOnce(new Response('{broken', { headers: { 'content-type': 'application/json' } })), 'LINKEDIN_SOURCE_INVALID_RESPONSE'],
    [managedFetch().mockResolvedValueOnce(listing([{ ...post, author: 'urn:li:organization:9999' }])), 'LINKEDIN_SOURCE_INVALID_RESPONSE'],
    [managedFetch().mockResolvedValueOnce(listing([{ ...post, publishedAt: 'unsupported-time' }])), 'LINKEDIN_SOURCE_NORMALIZATION_FAILED'],
  ] as const;
  for (const [fetchApi, code] of failureCases) {
    await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
      const response = await submit(root, { company_name: page });
      const result = await response.json();
      expect(result).toMatchObject({ error: { code } });
      expect(result).not.toHaveProperty('rows');
      expect(JSON.stringify(result)).not.toContain('upstream internal detail');
    });
  }
});

test('Managed Page output excludes draft, sponsored and reshared records', async () => {
  const fetchApi = managedFetch().mockResolvedValueOnce(listing([
    post,
    { ...post, id: 'urn:li:share:2', lifecycleState: 'DRAFT' },
    { ...post, id: 'urn:li:share:3', adContext: {}, commentary: 'Sponsored' },
    { ...post, id: 'urn:li:share:4', visibility: 'CONNECTIONS' },
    { ...post, id: 'urn:li:share:5', reshareContext: {} },
  ]));
  await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
    expect(await (await submit(root, { company_name: 'test-page' })).json()).toMatchObject({ rowCount: 1,
      provenance: { excludedRecords: 4 }, rows: [{ urn: post.id }] });
  });
});

test('Studio reports an Actor output contract failure after successful source normalization', async () => {
  const fetchApi = managedFetch().mockResolvedValueOnce(listing([post]));
  const handler = vi.spyOn(companyPosts, 'handler').mockReturnValueOnce([{ urn: { unexpected: 'invalid' } }]);
  try {
    await withServer({ linkedinCommunity: { page, accessToken }, linkedinCommunityFetch: fetchApi }, async root => {
      const response = await submit(root, { company_name: page });
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: { code: 'INVALID_OUTPUT', message: 'The Actor result failed output validation.' } });
      expect(handler).toHaveBeenCalledOnce();
    });
  } finally {
    handler.mockRestore();
  }
});
