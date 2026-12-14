import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';

interface BrowserCase {
  label: string;
  input: { identifier: string[] } | { keyword: string };
  expected: { urls: string[]; missing?: string[]; code?: string; companyIds?: string[] };
  export?: boolean;
}

interface CompanyResult {
  linkedin_url?: string;
  name?: string;
  basic_info?: { linkedin_url?: string; name?: string; company_id?: string };
  source_provenance?: { provider: string; origin: string; entity_id: string; revision_id: number; numeric_identity_qualifier?: string };
}

interface RunResult {
  source?: string;
  rows?: CompanyResult[];
  missingIds?: string[];
  error?: { code: string };
  displayOnly?: boolean;
}

const base = 'http://127.0.0.1:8787';
const fixtures = process.argv[2];
const destination = process.argv[3];
assert(fixtures && destination, 'Provide the scenario file and evidence directory.');
const cases = JSON.parse(await readFile(fixtures, 'utf8')) as BrowserCase[];
const directory = resolve(destination);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results: object[] = [];
const exportsChecked: object[] = [];
let failures = 0;
try {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 1500, height: 1000 } });
  await context.route('**/*', route => route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort('blockedbyclient'));
  const page = await context.newPage();
  const catalogResponse = page.waitForResponse(`${base}/api/actors`);
  await page.goto(base);
  const catalog = await (await catalogResponse).json() as { actors: { id: string; sourceModes: string[] }[] };
  assert.equal(catalog.actors.length, 20);
  assert.deepEqual(catalog.actors.filter(actor => actor.sourceModes.includes('wikidata_company')).map(actor => actor.id),
    ['02-company-detail', '04-company-search']);
  for (const example of cases) {
    const { input, label, expected } = example;
    const actor = 'identifier' in input ? '02-company-detail' : '04-company-search';
    let body: RunResult | undefined;
    let status: number | undefined;
    try {
      assert.match(label, /^[a-z0-9-]+$/);
      await page.reload();
      await page.locator(`[data-actor="${actor}"]`).click();
      if ('identifier' in input) {
        if (input.identifier.length > 1) {
          await page.getByRole('button', { name: 'Bulk add', exact: true }).click();
          const dialog = page.getByRole('dialog');
          await dialog.locator('textarea').fill(input.identifier.join('\n'));
          await dialog.getByRole('button', { name: 'Add values', exact: true }).click();
        } else {
          await page.locator('#identifier-1').fill(input.identifier[0]!);
        }
      } else {
        await page.locator('#keyword').fill(input.keyword);
      }
      const [response] = await Promise.all([
        page.waitForResponse(`${base}/api/actors/${actor}/run`),
        page.getByRole('button', { name: 'Run Actor', exact: true }).click(),
      ]);
      status = response.status();
      body = await response.json() as RunResult;
      const submitted = response.request().postDataJSON() as Record<string, unknown>;
      assert(!Object.keys(submitted).some(name => name.startsWith('source')));
      for (const [key, value] of Object.entries(input)) assert.deepEqual(submitted[key], value);
      await page.locator('#results-body .stat').getByText(/^(Succeeded|Failed|Partial)$/).waitFor();
      await page.screenshot({ path: resolve(directory, `${label}.png`), fullPage: true });
      if (expected.code) {
        assert.equal(body.error?.code, expected.code);
      } else {
        assert.equal(status, 200, JSON.stringify(body));
        assert.equal(body.source, 'wikidata_company');
        await page.getByText('Source · Wikidata company enrichment', { exact: true }).waitFor();
        assert(body.rows);
        const returnedUrls = body.rows.map(row => row.basic_info?.linkedin_url ?? row.linkedin_url);
        if ('identifier' in input || !expected.urls.length) assert.deepEqual(returnedUrls, expected.urls);
        else for (const url of expected.urls) assert(returnedUrls.includes(url), `Company search omitted ${url}`);
        if (expected.companyIds) {
          assert.deepEqual(body.rows.map(row => row.basic_info?.company_id), expected.companyIds);
          assert(body.rows.every(row => row.source_provenance?.numeric_identity_qualifier === 'P14756'));
        }
        assert.deepEqual(body.missingIds ?? [], expected.missing ?? []);
        for (const row of body.rows) {
          assert(row.basic_info?.name ?? row.name);
          assert.equal(row.source_provenance?.provider, 'wikidata_company');
          assert.equal(row.source_provenance?.origin, 'wikidata');
          assert.match(row.source_provenance?.entity_id ?? '', /^Q[1-9]\d*$/);
          assert(Number.isSafeInteger(row.source_provenance?.revision_id));
        }
        if (example.export) {
          assert(!body.displayOnly && body.rows.length);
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
            assert(content.includes('wikidata_company'));
            for (const row of body.rows) assert(content.includes(row.source_provenance!.entity_id));
            if (format === 'json') assert.deepEqual(JSON.parse(content), body.rows);
            if (format === 'jsonl') assert.deepEqual(content.trim().split('\n').map(line => JSON.parse(line)), body.rows);
            exportsChecked.push({ actor, label, format, records: body.rows.length, file: target });
          }
        }
      }
      results.push({ actor, label, input, status, body, pass: true });
    } catch (error) {
      failures++;
      results.push({ actor, label, input, status, body, pass: false, message: String(error) });
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(directory, 'studio-live.json'), `${JSON.stringify({ base, results, exportsChecked }, null, 2)}\n`);
}
console.log(`${results.length - failures}/${results.length} browser cases passed, ${exportsChecked.length} exports verified at ${base}.`);
if (failures) process.exitCode = 1;
