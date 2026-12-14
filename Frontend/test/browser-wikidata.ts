import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { createServer } from '../../packages/backend/src/server.ts';

const contact = process.env['ACTOR_WIKIDATA_CONTACT'];
assert(contact, 'Set ACTOR_WIKIDATA_CONTACT before running the live browser check.');
const output = resolve(process.argv[2] ?? 'test-results/wikidata-company');
const fixtures = JSON.parse(await readFile('audit/fixtures/registry.json', 'utf8'));
const pashupatastra: { url: string; slug: string } = fixtures.tracks.authorized_real.companyIdentifiers[0];
const microsoft = { id: 'Q2283', url: 'https://www.linkedin.com/company/microsoft/', name: 'Microsoft', website: 'microsoft.com' };
const apple = { id: 'Q312', url: 'https://www.linkedin.com/company/apple/', name: 'Apple Inc.', website: 'apple.com' };
const details = '02-company-detail';
const search = '04-company-search';
const source = 'Wikidata company enrichment';
const requests: object[] = [];
const runs: object[] = [];
await mkdir(output, { recursive: true });
const server = createServer({ wikidataContact: contact, wikidataFetch: async (resource, init) => {
  const url = new URL(String(resource));
  assert(['www.wikidata.org', 'query.wikidata.org'].includes(url.hostname));
  const start = performance.now();
  const reply = await fetch(resource, init);
  requests.push({ host: url.hostname, method: url.searchParams.get('action') ?? 'SPARQL', status: reply.status,
    elapsedMs: Math.round(performance.now() - start) });
  return reply;
} }).listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true });
  await context.route('**/*', route => route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort('blockedbyclient'));
  const page = await context.newPage();
  await page.goto(base);

  async function configure(actor: string) {
    await page.locator(`[data-actor="${actor}"]`).click();
    assert.equal(await page.getByLabel('Source format', { exact: true }).locator('option:checked').textContent(), source);
  }

  async function run(actor: string, label: string, status: number) {
    const [reply] = await Promise.all([
      page.waitForResponse(response => response.url() === `${base}/api/actors/${actor}/run`),
      page.getByRole('button', { name: 'Run Actor', exact: true }).click(),
    ]);
    const input = reply.request().postDataJSON();
    assert.equal(input.sourceData, undefined);
    assert.equal(input.sourceProvider, undefined);
    const result = await reply.json();
    runs.push({ actor, label, input, status: reply.status(), result });
    assert.equal(reply.status(), status, JSON.stringify(result));
    if (status === 200) {
      assert.equal(result.source, 'wikidata_company');
      await page.getByText(`Source · ${source}`, { exact: true }).waitFor();
    }
    return result;
  }

  function verifyIdentity(result: any, expected: typeof microsoft, detail: boolean) {
    const record = result.rows.find((output: any) => output.source_provenance?.entity_id === expected.id);
    assert(record, JSON.stringify(result));
    const entity = detail ? record.basic_info : record;
    assert.equal(entity.name, expected.name);
    assert.equal(entity.linkedin_url, expected.url);
    assert.equal(new URL(entity.website).hostname.replace(/^www\./, ''), expected.website);
    assert.equal(record.source_provenance.origin, 'wikidata');
    assert.equal(record.source_provenance.license, 'CC0-1.0');
    assert.equal(record.source_provenance.identity_property, 'P4264');
    assert(Number.isSafeInteger(record.source_provenance.revision_id));
    assert.match(entity.description, /technology/);
    assert(!Object.hasOwn(entity, 'follower_count'));
    assert(!Object.hasOwn(entity, 'company_id'));
    if (detail) {
      assert(Array.isArray(entity.industries) && entity.industries.length > 0);
      assert(record.locations?.headquarters?.address);
      assert(Number.isSafeInteger(record.stats?.employee_count));
      assert.match(record.source_provenance.employee_count_as_of, /^\d{4}/);
      assert(!Object.hasOwn(record.stats, 'follower_count'));
    }
  }

  await configure(details);
  await page.locator('#identifier-1').fill(microsoft.url);
  verifyIdentity(await run(details, 'Exact Microsoft URL', 200), microsoft, true);
  for (const [index, url] of [apple.url, pashupatastra.url].entries()) {
    await page.getByRole('button', { name: 'Add URL', exact: true }).click();
    await page.locator(`#identifier-${index + 2}`).fill(url);
  }
  const batch = await run(details, 'Microsoft, Apple and registered Pashupatastra URLs', 200);
  assert.equal(batch.rowCount, 2);
  assert.deepEqual(batch.missingIds, [pashupatastra.url]);
  verifyIdentity(batch, microsoft, true);
  verifyIdentity(batch, apple, true);
  await page.getByText('Partial', { exact: true }).waitFor();
  await page.screenshot({ path: resolve(output, 'detail-batch.png'), fullPage: true });

  const formats = ['json', 'jsonl', 'csv', 'tsv', 'xml', 'xlsx'];
  for (const format of formats) {
    await page.getByLabel('Export format', { exact: true }).selectOption(format);
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    if (format === 'xlsx') await page.getByRole('button', { name: 'Download Excel' }).click();
    const download = await pending;
    const target = resolve(output, download.suggestedFilename());
    await download.saveAs(target);
    const bytes = await readFile(target);
    const serialized = format === 'xlsx' ? strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']!) : bytes.toString();
    assert(serialized.includes('Q2283') && serialized.includes('Q312') && serialized.includes('wikidata_company'));
    if (format === 'json') assert.deepEqual(JSON.parse(serialized), batch.rows);
    if (format === 'jsonl') assert.deepEqual(serialized.trim().split('\n').map(line => JSON.parse(line)), batch.rows);
  }

  await page.reload();
  await configure(details);
  await page.locator('#identifier-1').fill(pashupatastra.url);
  const missing = await run(details, 'Registered Pashupatastra URL', 422);
  assert.equal(missing.error.code, 'WIKIDATA_NO_MATCH');

  await configure(search);
  for (const [keyword, expected] of [['Microsoft', microsoft], ['Apple', apple], ['Pashupatastra', undefined]] as const) {
    await page.locator('#keyword').fill(keyword);
    const result = await run(search, `Name search for ${keyword}`, 200);
    if (expected) verifyIdentity(result, expected, false);
    else assert.equal(result.rowCount, 0);
    if (expected === apple) await page.screenshot({ path: resolve(output, 'apple-search.png'), fullPage: true });
  }
  assert(requests.length >= 6);
  await writeFile(resolve(output, 'verified-formats.json'), `${JSON.stringify(formats)}\n`);
} finally {
  await browser.close();
  await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done()));
  await writeFile(resolve(output, 'studio-live.json'), `${JSON.stringify({ source, requests, runs }, null, 2)}\n`);
}
console.log('Live Wikidata company retrieval and exports verified through Actor Studio.');
