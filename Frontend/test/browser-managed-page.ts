import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../../packages/backend/src/server.ts';

const output = resolve(process.argv[2] ?? 'test-results/end-to-end-investigation/managed-page');
const registry = JSON.parse(await readFile('audit/fixtures/registry.json', 'utf8')) as {
  tracks: { authorized_real: { companyIdentifiers: { url: string; slug: string }[] } };
};
const [fixture] = registry.tracks.authorized_real.companyIdentifiers;
assert(fixture);
const organization = { id: '89000001', vanityName: fixture.slug };
const organizationUrn = `urn:li:organization:${organization.id}`;
const operatorToken = 'managed-page-test-double-only';
const post = { id: 'urn:li:share:8900000000000010001', author: organizationUrn, lifecycleState: 'PUBLISHED',
  visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED' }, publishedAt: 1710000000000,
  commentary: 'Controlled test double. This record did not come from LinkedIn.' };
const listing = (elements: object[]) => Response.json({ elements, paging: { links: [] } });
const interceptedCalls: { endpoint: string; query: Record<string, string> }[] = [];
const linkedinCommunityFetch: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  assert.equal(url.origin, 'https://api.linkedin.com');
  assert.equal(init?.method, 'GET');
  assert.equal(new Headers(init?.headers).get('Authorization'), `Bearer ${operatorToken}`);
  interceptedCalls.push({ endpoint: url.pathname, query: Object.fromEntries(url.searchParams) });
  if (url.pathname === '/rest/organizations') return listing([organization]);
  if (url.pathname === '/rest/organizationAcls') return listing([{ organizationTarget: organizationUrn, role: 'ADMINISTRATOR', state: 'APPROVED' }]);
  if (url.pathname === `/rest/organizations/${organization.id}`) return Response.json(organization);
  if (url.pathname === '/rest/posts') return listing([post]);
  throw new Error('Unexpected source call.');
};

await mkdir(output, { recursive: true });
const server = createServer({ linkedinCommunity: { page: fixture.url, accessToken: operatorToken }, linkedinCommunityFetch });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1360, height: 1000 }, serviceWorkers: 'block' });
  const unexpectedBrowserOrigins: string[] = [];
  await context.route('**/*', route => {
    const origin = new URL(route.request().url()).origin;
    if (origin === base) return route.continue();
    unexpectedBrowserOrigins.push(origin);
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  await page.goto(base);
  await page.locator('[data-actor="12-company-posts"]').click();
  await page.getByText('Managed Page posts · Display only').waitFor();
  await page.locator('#company_name').fill(fixture.url);
  const [result] = await Promise.all([
    page.waitForResponse(response => response.url() === `${base}/api/actors/12-company-posts/run`),
    page.getByRole('button', { name: 'Run Actor', exact: true }).click(),
  ]);
  assert.equal(result.status(), 200);
  const request = result.request().postDataJSON() as Record<string, unknown>;
  assert.deepEqual(Object.keys(request).sort(), ['company_name', 'limit', 'page_number', 'sort']);
  assert.equal(request['company_name'], fixture.url);
  const response = await result.json();
  assert.equal(response.source, 'linkedin_community_management');
  assert.equal(response.displayOnly, true);
  assert.equal(response.rowCount, 1);
  assert.equal(response.rows[0].urn, post.id);
  assert.equal(response.rows[0].source_provenance.organization, organizationUrn);
  assert.equal(response.rows[0].text, post.commentary);
  assert.equal(response.rows[0].posted_at, '2024-03-09T16:00:00.000Z');
  assert(!JSON.stringify(response).includes(operatorToken));
  await page.getByText('Source · LinkedIn Community Management', { exact: true }).waitFor();
  await page.getByText(post.commentary, { exact: true }).waitFor();
  await page.getByText('Display only · Exports and run history are disabled for this source.').waitFor();
  for (const name of ['Export', 'Copy', 'Fields']) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 0);
  await page.screenshot({ path: resolve(output, 'actor-12-controlled-browser.png'), fullPage: true });
  await page.getByRole('button', { name: 'Run History', exact: true }).click();
  await page.getByText('No saved runs', { exact: false }).waitFor();
  const exportResult = await fetch(`${base}/api/actors/12-company-posts/run?format=csv`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company_name: fixture.url }),
  });
  assert.equal(exportResult.status, 403);
  assert.equal((await exportResult.json()).error.code, 'LINKEDIN_EXPORT_NOT_PERMITTED');
  assert.equal(interceptedCalls.length, 4);
  assert.deepEqual(unexpectedBrowserOrigins, []);
  assert.deepEqual(browserErrors, []);
  await writeFile(resolve(output, 'actor-12-controlled-browser.json'), `${JSON.stringify({
    kind: 'CONTROLLED_HTTP_TEST_DOUBLE', genuineLinkedInRequests: 0, browserErrors, unexpectedBrowserOrigins, request,
    response, interceptedCalls, copyAndDownloadDisabled: true, historyEntries: 0, exportHttpStatus: 403,
  }, null, 2)}\n`);
  console.log('Actor 12 managed Page path passed in Chrome with a controlled HTTP test double.');
} finally {
  await browser?.close();
  await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
}
