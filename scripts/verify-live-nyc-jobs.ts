import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../packages/backend/src/server.ts';

// Facts transcribed from the separate City of New York Jobs posting pages.
const references = [{ id: '814619', title: 'Technical Writer', agency: 'DEPARTMENT OF BUILDINGS',
  location: '280 Broadway, 7th Floor, N.Y.', status: 'Full-time', posted: '2026-12-08', min: 69331, max: 92967,
  descriptionExcerpt: 'Reporting to Executive Staff in the Technical Affairs & Code Development division',
  url: 'https://cityjobs.nyc.gov/job/technical-writer-in-manhattan-jid-50025' },
{ id: '814522', title: 'Agency Attorney, II', agency: 'POLICE DEPARTMENT', location: '1 Police Plaza, N.Y.',
  status: 'Full-time', posted: '2026-12-08', min: 83000, max: 124381,
  descriptionExcerpt: 'The mission of the New York City Police Department is to enhance the quality of life',
  url: 'https://cityjobs.nyc.gov/job/agency-attorney-ii-in-nyc-all-boros-jid-50023' }];
const actor = '15-job-detail';
const output = resolve('test-results/nyc-open-data');
const actorOutput = resolve(output, actor);
const formats = ['json', 'jsonl', 'csv', 'tsv', 'xlsx', 'xml'];
await mkdir(actorOutput, { recursive: true });
const write = (file: string, value: unknown) => writeFile(resolve(output, file), `${JSON.stringify(value, null, 2)}\n`);
const server = createServer({ experimentalNycJobs: true });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 }, acceptDownloads: true });
  const remoteRequests: string[] = [];
  page.on('request', request => {
    if (!request.url().startsWith(`${base}/`) && !request.url().startsWith('blob:')) remoteRequests.push(request.url());
  });
  await page.goto(base);
  await page.locator(`[data-actor="${actor}"]`).click();
  await page.getByLabel('Source format', { exact: true }).selectOption('sourceProvider');
  await page.locator('#job_id-1').fill(references[0]!.id);
  await page.getByRole('button', { name: 'Add URL', exact: true }).click();
  await page.locator('#job_id-2').fill(references[1]!.id);
  const waiting = page.waitForResponse(response => response.url() === `${base}/api/actors/${actor}/run` && response.request().method() === 'POST');
  const started = performance.now();
  await page.getByRole('button', { name: 'Run Actor', exact: true }).click();
  const run = await waiting;
  const response = await run.json();
  await write(`${actor}/response.json`, response);
  assert.equal(run.status(), 200, JSON.stringify(response.error));
  assert.deepEqual(run.request().postDataJSON(), { job_id: references.map(record => record.id), sourceProvider: 'nyc_open_data' });
  assert.equal(response.source, 'nyc_open_data');
  assert.equal(response.rowCount, references.length);
  assert.deepEqual(response.missingIds, []);
  await page.getByText('Source · NYC Open Data', { exact: true }).waitFor();
  await page.getByText('Succeeded', { exact: true }).waitFor();
  for (const reference of references) await page.locator('#results-body').getByText(reference.id, { exact: true }).first().waitFor();
  const studioMs = Math.round(performance.now() - started);
  const fieldChecks = references.map((reference, index) => {
    const row = response.rows[index];
    assert.equal(row.source_provenance.dataset_id, 'kpav-sd4t');
    const pairs = {
      job_id: [row.job_id, reference.id], title: [row.job_info.title, reference.title],
      agency: [row.company_info.name, reference.agency], work_location: [row.job_info.location, reference.location],
      employment_status: [row.job_info.employment_status, reference.status], posting_date: [row.job_info.posted_at, reference.posted],
      salary_min: [row.salary_info.min_salary, reference.min], salary_max: [row.salary_info.max_salary, reference.max],
    };
    const comparisons = Object.entries(pairs).map(([field, [actual, expected]]) => ({ field, actual, expected, match: actual === expected }));
    comparisons.push({ field: 'description_excerpt', actual: row.job_info.description.replace(/\s+/g, ' ').includes(reference.descriptionExcerpt),
      expected: true, match: row.job_info.description.replace(/\s+/g, ' ').includes(reference.descriptionExcerpt) });
    return { id: reference.id, reference: reference.url, comparisons,
      availableAdditionalFields: ['salary_info.pay_period', 'job_info.experience_level'].filter(path => {
        const [section, field] = path.split('.');
        return row[section!]?.[field!] !== undefined;
      }) };
  });
  await page.screenshot({ path: resolve(output, 'studio.png'), fullPage: true });
  await page.getByLabel('Export rows', { exact: true }).selectOption('all');
  for (const format of formats) {
    await page.getByLabel('Export format', { exact: true }).selectOption(format);
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    if (format === 'xlsx') await page.getByRole('button', { name: 'Download Excel' }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), `${actor}-results.${format}`);
    await download.saveAs(resolve(actorOutput, `results.${format}`));
  }
  assert.deepEqual(remoteRequests, []);
  const checks = fieldChecks.flatMap(record => record.comparisons);
  const available = checks.filter(check => check.actual !== undefined && check.actual !== null).length;
  const matches = checks.filter(check => check.match).length;
  await write('index.json', { fixtureType: 'nyc_open_data', actors: [{ id: actor, rowCount: response.rowCount, formats }] });
  await write('live-test-results.json', { actor, source: response.source, inspectedAt: new Date().toISOString(),
    sourceEvidence: response.rows[0].source_provenance, returned: response.rowCount, requested: references.length,
    completeness: { comparableFieldsPresent: available, comparableFieldsExpected: checks.length },
    accuracy: { matched: matches, compared: checks.length, method: 'Separate official City Jobs posting pages. Descriptions checked by excerpt.' },
    fieldsUnavailableInFeed: ['LinkedIn job ID or URL', 'Listing views', 'Application counts', 'LinkedIn Easy Apply status', 'Canonical City Jobs posting URL'],
    runtime: { serverMs: response.durationMs, studioMs, backendProcessPeakRssKiB: process.resourceUsage().maxRSS },
    fieldChecks, liveLinkedIn: 'BLOCKED' });
  assert.equal(matches, checks.length, 'At least one published reference field differed. See the saved comparison.');
  console.log(`Actor 15 rendered ${response.rowCount} real NYC jobs in Studio. ${matches}/${checks.length} reference checks matched. Server ${response.durationMs} ms.`);
} finally {
  await browser?.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
