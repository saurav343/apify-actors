import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium, type Page, type Request as BrowserRequest, type Response as BrowserResponse } from 'playwright';
import { createServer } from '../packages/backend/src/server.ts';
import { memberUrl, profileKey } from '../packages/core/src/profile-identifier.ts';
import { definitions } from '../packages/backend/src/catalog.ts';
import { smokeFixtures } from '../packages/core/test/fixtures.ts';
import { postIdentifier } from '../packages/domains/src/posts.ts';
import { formFields, type RecordValue, type Schema } from '../Frontend/src/input.ts';

const fixtureRegistry = 'audit/fixtures/registry.json';
const referenceIndex = 'API MESTRO/reference-index.json';
const output = resolve(process.argv[2] ?? 'test-results/actor-input-acceptance');
const useRunningStudio = process.argv.includes('--running-studio');
const checkDiagnostics = process.argv.includes('--check-diagnostics');
const collection = (number: number) => Object.keys(smokeFixtures[number]!['sourceData'] as RecordValue)[0]!;
const readJson = async <T>(path: string): Promise<T> => JSON.parse(await readFile(path, 'utf8')) as T;
const save = (name: string, value: unknown) => writeFile(resolve(output, name), `${JSON.stringify(value, null, 2)}\n`);

interface ProfileFixture {
  index: number;
  url: string;
  slug: string;
  authorizationStatus: string;
  ownerTestingConsentConfirmed: boolean;
}
interface RunCase {
  name: string;
  input: RecordValue;
  fixture: 'REGISTERED_PROFILE_SELECTOR' | 'SUPPLIED_LINKEDIN_SELECTOR' | 'SUPPLIED_SEARCH_TERMS';
}
interface GateResponse { error?: { code: string; message: string; stage?: string; reason?: string } }
interface Reference {
  id: string;
  referenceReadme: { path: string; sha256: string };
  referenceOutputJson: { path: string; sha256: string };
}

const registry = await readJson<{ tracks: { authorized_real: {
  liveCollectionEnabled: boolean; profileIdentifiers: ProfileFixture[];
  companyIdentifiers: { url: string; slug: string; searchKeyword: string }[];
  postIdentifiers: { resolvedUrl: string; postId: string; urnCandidate: string }[];
  jobIdentifiers: { url: string; jobId: string }[];
  searchKeywords: string[];
} } }>(fixtureRegistry);
const { profileIdentifiers: fixtures, companyIdentifiers: [company], postIdentifiers: [post], jobIdentifiers: [job],
  searchKeywords } = registry.tracks.authorized_real;
assert(company && post && job && searchKeywords.length >= 3);
assert.equal(new URL(company.url).pathname, `/company/${company.slug}/`);
assert.equal(postIdentifier(post.resolvedUrl), post.postId);
assert.equal(postIdentifier(post.urnCandidate), post.postId);
assert.equal(new URL(job.url).pathname, `/jobs/view/${job.jobId}/`);
const normalization = fixtures.map(fixture => {
  const canonical = memberUrl(fixture.url);
  const normalizedKey = profileKey(fixture.url);
  assert.equal(canonical?.slug, fixture.slug);
  assert.equal(normalizedKey, profileKey(fixture.slug));
  return { ...fixture, canonical, normalizedKey };
});
assert(fixtures.length >= 4);
assert.equal(new Set(normalization.map(fixture => fixture.normalizedKey)).size, fixtures.length);
const { actors: references } = await readJson<{ actors: Reference[] }>(referenceIndex);
assert.equal(references.length, definitions.size);
const checkedReferences = await Promise.all(references.flatMap(actor => [actor.referenceReadme, actor.referenceOutputJson].map(async file => {
  const bytes = await readFile(file.path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256, file.path);
  return file.path;
})));

const input = (name: string, input: RecordValue): RunCase => ({ name, input, fixture: 'SUPPLIED_LINKEDIN_SELECTOR' });
const query = (name: string, input: RecordValue): RunCase => ({ name, input, fixture: 'SUPPLIED_SEARCH_TERMS' });
const postInputs = (field: string, options: RecordValue = {}): RunCase[] => [
  input('canonical-post-url', { ...options, [field]: [post.resolvedUrl] }),
  input('post-id', { ...options, [field]: [post.postId] }),
  input('same-post-url-and-id-batch', { ...options, [field]: [post.resolvedUrl, post.postId] }),
];
const supplied: Record<number, RunCase[]> = {
  2: [input('company-page', { identifier: [company.url] }), input('same-company-url-and-slug-batch', { identifier: [company.url, company.slug] })],
  3: searchKeywords.map(keyword => query('current-job-title', { current_job_title: keyword, include_email: false, max_profiles: 3 })),
  4: [query('company-keyword', { keyword: company.searchKeyword, page_number: 1, limit: 3 }),
    query('company-keyword-size-page-two', { keyword: company.searchKeyword, company_sizes: ['11-50 employees'], page_number: 2, limit: 2 })],
  7: [input('company-page', { identifier: company.url, max_employees: 3 }),
    input('company-with-job-title-filter', { identifier: company.url, max_employees: 2, job_title: searchKeywords[1] })],
  8: [input('company-page-single-item-batch', { company_names: [company.url], limit: 3 }),
    input('same-company-url-and-slug-batch', { company_names: [company.url, company.slug], limit: 3 })],
  11: [
    ...searchKeywords.map(keyword => query('post-keyword', { keyword, limit: 3 })),
    query('post-keywords-or', { keyword: `"${searchKeywords[0]}" OR "${searchKeywords[2]}"`, limit: 3 }),
    query('post-search-date-sort-page-two', { keyword: searchKeywords[0], date_filter: 'past-week', sort_type: 'date_posted', page_number: 2, limit: 2 }),
  ],
  12: [input('company-page', { company_name: company.url, sort: 'recent', limit: 3 }),
    input('company-page-two', { company_name: company.url, page_number: 2, sort: 'recent', limit: 2 })],
  13: postInputs('post_urls'),
  14: [
    ...searchKeywords.map(keywords => query('job-keywords-local-default-location', { keywords, limit: 3 })),
    query('job-keywords-combined-local-default-location', { keywords: `${searchKeywords[0]} ${searchKeywords[1]}`, limit: 3 }),
    query('job-search-filtered-page-two', { keywords: searchKeywords[1], location: 'Gurugram', remote: 'hybrid', sort: 'recent',
      date_posted: 'week', easy_apply: 'true', experienceLevel: 'mid_senior', page_number: 2, limit: 2 }),
  ],
  15: [input('job-url', { job_id: [job.url] }), input('job-id', { job_id: [job.jobId] }),
    input('same-job-url-and-id-batch', { job_id: [job.url, job.jobId] })],
  17: [...postInputs('post_urls', { reaction_type: 'ALL', page_number: 1, limit: 3 }),
    input('praise-reactions-page-two', { post_urls: [post.postId], reaction_type: 'PRAISE', page_number: 2, limit: 2 })],
  19: [...postInputs('postIds', { page_number: 1, limit: 3 }),
    input('post-comments-relevance-page-two', { postIds: [post.postId], sortOrder: 'most relevant', page_number: 2, limit: 2 })],
  20: [...postInputs('post_urls', { page_number: 1, limit: 3 }),
    input('post-reshares-page-two', { post_urls: [post.postId], page_number: 2, limit: 2 })],
};

function casesFor(number: number): RunCase[] {
  const provided = supplied[number];
  if (provided) return provided;
  const scalar = number === 1 || number === 9;
  const options = [1, 5, 6].includes(number) ? { includeEmail: false } : { limit: 3 };
  const cases: RunCase[] = fixtures.map(fixture => ({
    name: `profile-${fixture.index}`, fixture: 'REGISTERED_PROFILE_SELECTOR' as const,
    input: { ...options, ...(scalar ? { username: fixture.url } : { usernames: [fixture.url] }) },
  }));
  if (!scalar) cases.push({ name: 'four-profile-batch', fixture: 'REGISTERED_PROFILE_SELECTOR',
    input: { ...options, usernames: fixtures.map(fixture => fixture.url) } });
  if (number === 6) cases.push({ name: 'profile-localized', fixture: 'REGISTERED_PROFILE_SELECTOR',
    input: { ...options, usernames: [fixtures[0]!.url], locale: 'en_US' } });
  if (number === 9) cases.push({ name: 'profile-posts-page-two', fixture: 'REGISTERED_PROFILE_SELECTOR',
    input: { username: fixtures[0]!.url, page_number: 2, limit: 2 } });
  if (number === 10) cases.push({ name: 'comma-separated-profile-batch', fixture: 'REGISTERED_PROFILE_SELECTOR',
    input: { ...options, usernames: [fixtures.map(fixture => fixture.url).join(', ')] } });
  return cases;
}

async function fillForm(page: Page, schema: Schema, input: RecordValue): Promise<void> {
  const advanced = page.locator('details.options');
  if (await advanced.count() && await advanced.getAttribute('open') === null) await advanced.locator('summary').click();
  for (const field of formFields(schema)) {
    const value = input[field.name];
    if (value === undefined) continue;
    if (!Array.isArray(value)) {
      const control = page.locator(`#${field.name}`);
      if (field.schema.enum) await control.selectOption(String(value));
      else if (typeof value === 'boolean') await control.setChecked(value);
      else await control.fill(String(value));
      continue;
    }
    const initial = page.locator(`#${field.name}-1`);
    const group = page.locator('fieldset').filter({ has: initial });
    const clear = group.getByRole('button', { name: 'Clear all' });
    if (await clear.isEnabled()) await clear.click();
    for (const [index, entry] of value.entries()) {
      if (index) await group.getByRole('button', { name: 'Add URL' }).click();
      const control = group.locator(`#${field.name}-${index + 1}`);
      if (field.schema.items?.enum) await control.selectOption(String(entry));
      else await control.fill(String(entry));
    }
  }
}

await mkdir(output, { recursive: true });
const server = useRunningStudio ? undefined : createServer();
if (server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
}
const base = server ? `http://127.0.0.1:${(server.address() as AddressInfo).port}` : 'http://127.0.0.1:8787';
const externalAttempts: string[] = [];
let browser;
try {
  const catalogResponse = await fetch(`${base}/api/actors`);
  assert(catalogResponse.ok, `Cannot read the Actor catalog at ${base}`);
  const catalog = await catalogResponse.json() as { actors: { id: string; liveAcquisition: string; linkedinStatus?: string }[] };
  assert.deepEqual(catalog.actors.map(actor => actor.id).sort(), [...definitions.keys()].sort());
  const currentCatalog = catalog.actors.every(actor => typeof actor.linkedinStatus === 'string');
  assert(useRunningStudio || currentCatalog, 'The workspace backend should expose the current acquisition diagnostics.');
  const noSourceStatuses = [undefined, 'ADAPTER_NOT_IMPLEMENTED', 'OPERATOR_CONFIGURATION_MISSING'];
  assert(catalog.actors.every(actor => actor.liveAcquisition === 'BLOCKED' && noSourceStatuses.includes(actor.linkedinStatus)),
    'This source-gate check needs acquisition disabled.');
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1360, height: 1000 }, serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin === base) return route.continue();
    externalAttempts.push(target.origin);
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  await page.goto(base);
  await page.getByText('Backend connected').waitFor();
  const runButton = page.getByRole('button', { name: 'Run Actor', exact: true });
  const tests = [];
  let studioRequests = 0;
  let browserRejected = 0;
  for (const [id, definition] of definitions) {
    const number = Number(id.slice(0, 2));
    const route = `${base}/api/actors/${id}/run`;
    const expectedReason = catalog.actors.find(actor => actor.id === id)?.linkedinStatus;
    await page.locator(`[data-actor="${id}"]`).click();
    const title = String(definition.inputSchema['title']).replace(/^Scoped /, '');
    await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor();
    await page.getByLabel('Source format', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Source format', { exact: true }).inputValue(), 'linkedin');
    const cases = [];
    const actor10Schema = number === 10 ? await (await fetch(`${base}/api/actors/${id}`)).json() as { inputSchema: Schema } : undefined;
    for (const [caseIndex, testCase] of casesFor(number).entries()) {
      await fillForm(page, definition.inputSchema, testCase.input);
      if (testCase.name === 'comma-separated-profile-batch') {
        if (actor10Schema?.inputSchema.properties?.['usernames']?.['x-allowCommaSeparatedIdentifiers'] !== true) {
          assert(!currentCatalog, `${id} is missing comma-separated support from its schema.`);
          let emitted = 0;
          const count = (request: BrowserRequest) => {
            if (request.url() === route && request.method() === 'POST') emitted++;
          };
          page.on('request', count);
          await runButton.click();
          const error = page.locator('#input-status.input-error');
          await error.waitFor();
          page.off('request', count);
          assert.equal(emitted, 0, id);
          const screenshot = `${id}-${testCase.name}-browser-validation.png`;
          await page.screenshot({ path: resolve(output, screenshot), fullPage: true });
          cases.push({ name: testCase.name, fixture: testCase.fixture, input: testCase.input, screenshot,
            browserValidation: { status: 'REJECTED_BY_LEGACY_SCHEMA', message: await error.innerText(), emitted } });
          browserRejected++;
          continue;
        }
        await page.getByText(`${fixtures.length} valid · 1000 max`, { exact: true }).waitFor();
      }
      const started = performance.now();
      const [response] = await Promise.all([
        page.waitForResponse(result => result.url() === route && result.request().method() === 'POST'),
        runButton.click(),
      ]);
      const request = response.request().postDataJSON() as RecordValue;
      for (const [key, value] of Object.entries(testCase.input)) assert.deepEqual(request[key], value, `${id} ${key}`);
      assert(!['sourceData', 'sourceHtml', 'sourceProvider'].some(key => Object.hasOwn(request, key)), id);
      const body = await response.json() as GateResponse;
      studioRequests++;
      const browserToApiMs = Math.round(performance.now() - started);
      assert.equal(response.status(), 422, id);
      assert.equal(body.error?.code, 'LIVE_SOURCE_BLOCKED', id);
      if (checkDiagnostics) {
        assert.equal(body.error?.stage, 'source_selection', id);
        assert.equal(body.error?.reason, expectedReason, id);
      }
      const failure = page.getByRole('alert').filter({ hasText: checkDiagnostics ? expectedReason! : 'LIVE_SOURCE_BLOCKED' });
      await failure.waitFor();
      await page.getByText('No records returned', { exact: true }).waitFor();
      const exportControls = page.locator('#results-actions button[data-format]');
      assert.equal(await exportControls.count(), 6, id);
      assert.equal(await page.locator('#results-actions button[data-format]:enabled').count(), 0, id);
      const screenshot = caseIndex === 0 || testCase.name === 'comma-separated-profile-batch' ||
        (number === 5 && testCase.name === 'four-profile-batch') ? `${id}-${testCase.name}.png` : undefined;
      if (screenshot) await page.screenshot({ path: resolve(output, screenshot), fullPage: true });

      let emptyCollection: { name: string; http: number; body: object } | undefined;
      if (server) {
        const name = collection(number);
        const offline = await fetch(route, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...request, sourceData: { [name]: [] } }) });
        const result = await offline.json() as { error?: { code: string }; source?: string };
        if (offline.ok) assert.equal(result.source, 'authorized_json', id);
        else {
          assert.equal(offline.status, 422, id);
          assert.equal(result.error?.code, 'RECORD_NOT_FOUND', id);
        }
        emptyCollection = { name, http: offline.status, body: result };
      }
      cases.push({ name: testCase.name, fixture: testCase.fixture, request, browserToApiMs, ...(screenshot ? { screenshot } : {}),
        selectorOnly: { http: response.status(), body }, browser: { failure: await failure.innerText(), records: 0, exportControlsDisabled: 6 },
        ...(emptyCollection ? { emptyCollection } : {}) });
    }
    const studioSequential = [];
    if ([1, 7, 9, 12].includes(number)) {
      const field = number === 7 ? 'identifier' : number === 12 ? 'company_name' : 'username';
      const values: string[] = number === 7 || number === 12 ? [company.url, company.slug] : fixtures.map(fixture => fixture.url);
      await page.getByRole('checkbox', { name: 'Run multiple identifiers separately' }).check();
      await fillForm(page, { ...definition.inputSchema, properties: { ...definition.inputSchema['properties'] as object,
        [field]: { type: 'array', items: { type: 'string' } },
      } }, { [field]: values });
      const responses: BrowserResponse[] = [];
      const collect = (response: BrowserResponse) => {
        if (response.url() === route && response.request().method() === 'POST') responses.push(response);
      };
      page.on('response', collect);
      await runButton.click();
      await page.waitForFunction(() => (document.querySelector('#run') as HTMLButtonElement | null)?.disabled === false);
      page.off('response', collect);
      assert.equal(responses.length, values.length, id);
      for (const [index, response] of responses.entries()) {
        const request = response.request().postDataJSON() as RecordValue;
        assert.equal(request[field], values[index], id);
        assert.equal(response.status(), 422, id);
        assert(!['sourceData', 'sourceHtml', 'sourceProvider'].some(key => Object.hasOwn(request, key)), id);
        const body = await response.json() as GateResponse;
        assert.equal(body.error?.code, 'LIVE_SOURCE_BLOCKED', id);
        if (checkDiagnostics) {
          assert.equal(body.error?.stage, 'source_selection', id);
          assert.equal(body.error?.reason, expectedReason, id);
        }
        studioSequential.push({ request, http: response.status(), body });
        studioRequests++;
      }
    }
    tests.push({ id, name: title, cases, ...(studioSequential.length ? { studioSequential } : {}) });
  }
  assert.deepEqual(externalAttempts, []);
  assert.deepEqual(browserErrors, []);
  await save('studio-runs.json', { recordedAtUtc: new Date().toISOString(), base, currentCatalog, checkDiagnostics, catalog: catalog.actors, localOnly: true, fixtureRegistry, referenceIndex, normalization,
    originalsWithMatchingSha256: checkedReferences, externalAttempts, browserErrors,
    testProcessPeakRssKiB: process.resourceUsage().maxRSS,
    totals: { actors: tests.length, studioRequests, browserRejected },
    acquisition: 'BLOCKED', tests });
  console.log(`Checked ${tests.length} Actors and ${studioRequests} Studio requests on loopback. ${browserRejected} rejected before submission.`);
} finally {
  await browser?.close();
  if (server) await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
}
