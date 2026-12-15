import { spawnSync } from 'node:child_process';
import { expect, test, vi } from 'vitest';
import { probeLinkedInCommunity } from '../src/linkedin-community.ts';

const options = { accessToken: 'test-token', organization: '123456' };
const author = 'urn:li:organization:123456';
const post = { id: 'urn:li:share:8900000000000000001', author, lifecycleState: 'PUBLISHED', commentary: 'Private fixture text' };
const acl = { organization: author, role: 'ADMINISTRATOR', state: 'APPROVED' };
const page = (elements: object[], links: object[] = []) => Response.json({ elements, paging: { links } });

test('The native Node probe blocks execution without an approved token', () => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'ACTOR_LINKEDIN_CM_ACCESS_TOKEN'));
  const result = spawnSync(process.execPath, ['scripts/probe-linkedin-community.ts', '--organization', '123456'], { env, encoding: 'utf8', timeout: 5_000 });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(JSON.parse(result.stderr)).toMatchObject({ code: 'APPROVED_TOKEN_REQUIRED' });
});

test('Community probe binds a company URL, follows typed post identity, and returns field coverage only', async () => {
  const urls: URL[] = [];
  const replies = [page([acl]), Response.json({ id: 123456, vanityName: 'test-page' }),
    page([post]), Response.json(post), Response.json({ entity: post.id, commentSummary: { count: 4 } })];
  const upstream = vi.fn<typeof fetch>(async (url, init) => {
    urls.push(new URL(String(url)));
    expect(init?.method).toBe('GET');
    expect(init?.redirect).toBe('error');
    expect(new Headers(init?.headers).get('LinkedIn-Version')).toBe('202611');
    return replies.shift()!;
  });
  const result = await probeLinkedInCommunity({ ...options, page: 'https://www.linkedin.com/company/test-page/', sampleDetail: true, engagement: true }, upstream);
  expect(urls.every(url => url.origin === 'https://api.linkedin.com')).toBe(true);
  expect(urls[2]?.searchParams.get('author')).toBe(author);
  expect(decodeURIComponent(urls[3]!.pathname)).toBe(`/rest/posts/${post.id}`);
  expect(result).toMatchObject({ organizationBindingChecked: true, postFinder: { uniquePublishedPosts: 1 },
    detailFields: expect.arrayContaining(['commentary']), engagementFields: ['commentSummary'], requests: 5 });
  expect(JSON.stringify(result)).not.toContain(post.commentary);
  expect(JSON.stringify(result)).not.toContain(post.id);
});

test('Community probe checks the Page ACL before retrieving content', async () => {
  const upstream = vi.fn<typeof fetch>(async () => page([{ ...acl, state: 'REQUESTED' }]));
  await expect(probeLinkedInCommunity(options, upstream)).rejects.toMatchObject({ code: 'PAGE_ROLE_UNCONFIRMED' });
  expect(upstream).toHaveBeenCalledOnce();
});

test('Community probe can start with the company Page URL and bind its official organization ID', async () => {
  const upstream = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(page([{ id: 123456, vanityName: 'test-page' }]))
    .mockResolvedValueOnce(page([acl]))
    .mockResolvedValueOnce(Response.json({ id: 123456, vanityName: 'test-page', localizedName: 'Test Page' }))
    .mockResolvedValueOnce(page([post]));
  const result = await probeLinkedInCommunity({ accessToken: options.accessToken, page: 'https://www.linkedin.com/company/test-page/home/' }, upstream);
  const urls = upstream.mock.calls.map(([url]) => new URL(String(url)));
  expect(urls[0]?.pathname).toBe('/rest/organizations');
  expect(urls[0]?.searchParams.get('q')).toBe('vanityName');
  expect(urls[0]?.searchParams.get('vanityName')).toBe('test-page');
  expect(urls[1]?.pathname).toBe('/rest/organizationAcls');
  expect(urls[2]?.pathname).toBe('/rest/organizations/123456');
  expect(urls[3]?.searchParams.get('author')).toBe(author);
  expect(result).toMatchObject({ administratorConfirmed: true, organizationBindingChecked: true, requests: 4 });
});

test('Community probe stops at the vanity finder when Page identity is ambiguous', async () => {
  const upstream = vi.fn<typeof fetch>().mockResolvedValueOnce(page([
    { id: 123456, vanityName: 'test-page' }, { id: 654321, vanityName: 'test-page' },
  ]));
  await expect(probeLinkedInCommunity({ accessToken: options.accessToken, page: 'test-page' }, upstream))
    .rejects.toMatchObject({ code: 'PAGE_IDENTITY_MISMATCH' });
  expect(upstream).toHaveBeenCalledOnce();
});

test('Community probe fails closed on off-origin pagination and unknown post identity', async () => {
  const upstream = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(page([acl]))
    .mockResolvedValueOnce(page([post], [{ rel: 'next', href: 'https://outside.example/rest/posts?start=10' }]));
  await expect(probeLinkedInCommunity(options, upstream)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  expect(upstream).toHaveBeenCalledTimes(2);
  upstream.mockReset().mockResolvedValueOnce(page([acl])).mockResolvedValueOnce(page([post]));
  await expect(probeLinkedInCommunity({ ...options, post: 'urn:li:ugcPost:8900000000000000001' }, upstream))
    .rejects.toMatchObject({ code: 'POST_NOT_IN_PAGE_SCOPE' });
  expect(upstream).toHaveBeenCalledTimes(2);
});

test('Community probe reports rate limiting without retrying or returning an upstream body', async () => {
  const upstream = vi.fn<typeof fetch>(async () => new Response('private error body', { status: 429, headers: { 'Retry-After': '60' } }));
  await expect(probeLinkedInCommunity(options, upstream)).rejects.toMatchObject({ code: 'LINKEDIN_RATE_LIMITED', status: 429, retryAfter: '60' });
  expect(upstream).toHaveBeenCalledOnce();
});
