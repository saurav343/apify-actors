import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';

const phase = process.argv[2];
assert(phase === 'before' || phase === 'after' || phase === 'acceptance');
const base = 'http://127.0.0.1:8787';
const directory = resolve(phase === 'acceptance' ? 'test-results/live-ui-retest' : 'test-results/main-runtime-investigation');
const screenshots = resolve(directory, `${phase}-screenshots`);
const fixtures = JSON.parse(await readFile('audit/fixtures/registry.json', 'utf8')).tracks.authorized_real;
const profile = String(fixtures.profileIdentifiers[1].url);
const authorizedProfiles = fixtures.profileIdentifiers
  .filter((entry: { ownerTestingConsentConfirmed?: boolean }) => entry.ownerTestingConsentConfirmed === true)
  .map((entry: { url: string }) => entry.url) as string[];
const profileBatch = phase === 'acceptance' ? authorizedProfiles : [profile];
const company = String(fixtures.companyIdentifiers[0].url);
const post = String(fixtures.postIdentifiers[0].resolvedUrl);
const job = String(fixtures.jobIdentifiers[0].url);
const microsoft = 'https://www.linkedin.com/company/microsoft/';
const apple = 'https://www.linkedin.com/company/apple/';
const ibm = 'https://www.linkedin.com/company/ibm/';
const tests: [string, string, Record<string, string | string[]>][] = [
  ['01-profile-detail', 'profile', { username: profile }],
  ['02-company-detail', 'mixed-company-batch', { identifier: [microsoft, apple, company] }],
  ['02-company-detail', 'pashupatastra', { identifier: [company] }],
  ['03-profile-search', 'title', { current_job_title: fixtures.searchKeywords[1] }],
  ['04-company-search', 'google', { keyword: 'GOOGLE' }],
  ['05-profile-batch', 'profile', { usernames: profileBatch }],
  ['06-profile-full-sections', 'profile', { usernames: profileBatch }],
  ['07-company-employees', 'company', { identifier: company }],
  ['08-company-posts-batch', 'company', { company_names: [company] }],
  ['09-profile-posts', 'profile', { username: profile }],
  ['10-mass-profile-posts', 'batch', { usernames: phase === 'acceptance' ? authorizedProfiles : [profile, String(fixtures.profileIdentifiers[0].url)] }],
  ['11-posts-search', 'keywords', { keyword: fixtures.searchKeywords[0] }],
  ['12-company-posts', 'company', { company_name: company }],
  ['13-post-detail', 'post', { post_urls: [post] }],
  ['14-jobs-search', 'keywords', { keywords: fixtures.searchKeywords[1], location: 'India' }],
  ['15-job-detail', 'job', { job_id: [job] }],
  ['16-profile-reactions', 'profile', { usernames: profileBatch }],
  ['17-post-reactions', 'post', { post_urls: [post] }],
  ['18-profile-comments', 'profile', { usernames: profileBatch }],
  ['19-post-engagements', 'post', { postIds: [post] }],
  ['20-post-reshares', 'post', { post_urls: [post] }],
];

interface RunBody {
  source?: string;
  rows?: { source_provenance?: { origin?: string; entity_id?: string; provider?: string }; error?: unknown;
    linkedin_url?: string; basic_info?: { linkedin_url?: string; name?: string } }[];
  missingIds?: string[];
  displayOnly?: boolean;
  error?: { code: string };
}

await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 1600, height: 1050 } });
await context.route('**/*', route => route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort('blockedbyclient'));
const page = await context.newPage();
const runs: { actor: string; label: string; input: unknown; status: number; body: RunBody; screenshot: string }[] = [];
const exportsChecked: object[] = [];
try {
  const catalogResponse = page.waitForResponse(`${base}/api/actors`);
  const bundleResponse = page.waitForResponse(`${base}/studio/app.js`);
  await page.goto(base);
  const catalog = await (await catalogResponse).json() as { actors: { id: string; sourceModes: string[] }[] };
  const bundleSha256 = createHash('sha256').update(await (await bundleResponse).body()).digest('hex');
  const localBundleSha256 = createHash('sha256').update(await readFile('dist-studio/app.js')).digest('hex');
  assert.equal(catalog.actors.length, 20);
  const wikiEnabled = catalog.actors.some(actor => actor.sourceModes.includes('wikidata_company'));
  await writeFile(resolve(directory, `runtime-${phase}.json`), `${JSON.stringify({ base, bundleSha256, localBundleSha256, wikiEnabled, ...catalog }, null, 2)}\n`);

  async function clickRun([actor, label, input]: typeof tests[number]) {
    await page.reload();
    const tile = page.locator(`[data-actor="${actor}"]`);
    await tile.click();
    for (const [name, value] of Object.entries(input)) {
      if (!Array.isArray(value)) {
        const inputField = page.locator(`#${name}`);
        await inputField.waitFor({ state: 'attached' });
        if (!await inputField.isVisible()) await page.getByText('Advanced options', { exact: true }).click();
        await inputField.fill(value);
        continue;
      }
      for (const [index, entry] of value.entries()) {
        if (index > 0) await page.getByRole('button', { name: 'Add URL', exact: true }).click();
        await page.locator(`#${name}-${index + 1}`).fill(entry);
      }
    }
    const [response] = await Promise.all([
      page.waitForResponse(`${base}/api/actors/${actor}/run`),
      page.getByRole('button', { name: 'Run Actor', exact: true }).click(),
    ]);
    const body = await response.json() as RunBody;
    await page.locator('#results-body .stat').getByText(/^(Succeeded|Failed|Partial)$/).waitFor();
    const screenshot = resolve(screenshots, `${actor}-${label}.png`);
    await page.screenshot({ path: screenshot, fullPage: true });
    const submitted = response.request().postDataJSON();
    assert(Object.keys(input).every(key => JSON.stringify(submitted[key]) === JSON.stringify(input[key])));
    assert(Object.keys(submitted).every(key => !key.startsWith('source')));
    runs.push({ actor, label, input: submitted, status: response.status(), body, screenshot });
    return body;
  }

  async function verifyExports(actor: string, label: string, rows: NonNullable<RunBody['rows']>, source: string) {
    for (const format of ['json', 'jsonl', 'csv', 'tsv', 'xml', 'xlsx']) {
      await page.getByLabel('Export format', { exact: true }).selectOption(format);
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export', exact: true }).click();
      if (format === 'xlsx') await page.getByRole('button', { name: 'Download Excel' }).click();
      const download = await pending;
      const target = resolve(directory, `${label}-${download.suggestedFilename()}`);
      await download.saveAs(target);
      const bytes = await readFile(target);
      const content = format === 'xlsx' ? strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']!) : bytes.toString();
      assert(content.includes(source));
      if (format === 'json') assert.deepEqual(JSON.parse(content), rows);
      if (format === 'jsonl') assert.deepEqual(content.trim().split('\n').map(line => JSON.parse(line)), rows);
      exportsChecked.push({ actor, label, format, path: target, rows: rows.length, provenance: source });
    }
  }

  for (const entry of tests) {
    const body = await clickRun(entry);
    const source = body.source;
    if (phase === 'acceptance' && source && !body.displayOnly &&
      ['wikidata_company', 'independent_publisher_feed', 'linkedin_community_management'].includes(source) &&
      body.rows?.some(row => !row.error && row.source_provenance?.provider === source)) {
      await verifyExports(entry[0], entry[1], body.rows, source);
    }
    if (phase === 'after' && wikiEnabled && entry[1] === 'mixed-company-batch') {
      assert.equal(body.source, 'wikidata_company');
      assert.deepEqual(body.rows?.map(row => row.source_provenance?.entity_id), ['Q2283', 'Q312']);
      assert.deepEqual(body.missingIds, [company]);
      await page.getByText('Source · Wikidata company enrichment', { exact: true }).waitFor();
      for (const format of ['json', 'jsonl', 'csv', 'tsv', 'xml', 'xlsx']) {
        await page.getByLabel('Export format', { exact: true }).selectOption(format);
        const pending = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export', exact: true }).click();
        if (format === 'xlsx') await page.getByRole('button', { name: 'Download Excel' }).click();
        const download = await pending;
        const target = resolve(directory, download.suggestedFilename());
        await download.saveAs(target);
        const bytes = await readFile(target);
        const content = format === 'xlsx' ? strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']!) : bytes.toString();
        assert(content.includes('Q2283') && content.includes('Q312') && content.includes('wikidata_company'));
        if (format === 'json') assert.deepEqual(JSON.parse(content), body.rows);
        if (format === 'jsonl') assert.deepEqual(content.trim().split('\n').map(line => JSON.parse(line)), body.rows);
        exportsChecked.push({ format, path: target, rows: 2, provenance: 'wikidata_company' });
      }
    }
    if (phase === 'after' && wikiEnabled && entry[1] === 'pashupatastra') assert.equal(body.error?.code, 'WIKIDATA_NO_MATCH');
    if (phase === 'after' && wikiEnabled && entry[1] === 'google') {
      assert.equal(body.source, 'wikidata_company');
      assert(body.rows?.some(row => row.linkedin_url === 'https://www.linkedin.com/company/google/' && row.source_provenance?.origin === 'wikidata'));
    }
  }
  if (phase === 'after' && wikiEnabled) {
    const extra = await clickRun(['02-company-detail', 'unseen-ibm', { identifier: [ibm] }]);
    assert(extra.rows?.some(row => row.basic_info?.linkedin_url === ibm && row.source_provenance?.origin === 'wikidata'));
  }
} finally {
  await browser.close();
  await writeFile(resolve(directory, `browser-network-${phase}.json`), `${JSON.stringify({ base, runs, exportsChecked }, null, 2)}\n`);
}
