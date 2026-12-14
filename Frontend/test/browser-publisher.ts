import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { createServer } from '../../packages/backend/src/server.ts';

const output = resolve(process.argv[2] ?? 'test-results/publisher-feed');
const registry = JSON.parse(await readFile('audit/fixtures/registry.json', 'utf8')) as {
  tracks: { authorized_real: { jobIdentifiers: { url: string; jobId: string }[] } };
};
const registeredJob = registry.tracks.authorized_real.jobIdentifiers[0]!;
const fixtureId = '9876543210987654321';
const secondUrl = `https://www.linkedin.com/jobs/view/${fixtureId}/`;
const publisher = 'Controlled publisher fixture';
const endpoint = 'https://publisher.example/jobs.json';
const actor = '15-job-detail';
const mappings = [{ publisherId: 'test-one', linkedinUrl: registeredJob.url }, { publisherId: 'test-two', linkedinUrl: secondUrl }];
const records = mappings.map((entry, index) => ({ ...entry, fields: { job_info: { title: `Publisher fixture ${index + 1}` } } }));

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const verification: object[] = [];
try {
  for (const canExport of [true, false]) {
    let transportCalls = 0;
    const server = createServer({ publisherFeeds: [{ datasetId: 'controlled-feed', endpoint, publisher, maxAgeSeconds: 3600,
      actors: [actor], mappings, permissions: { acquire: true, display: true, retain: canExport, export: canExport,
        evidenceUrl: 'https://publisher.example/grant' } }], publisherFetch: async (url, init) => {
      assert.equal(url, endpoint);
      assert.equal(init?.redirect, 'error');
      transportCalls++;
      return Response.json({ version: 1, datasetId: 'controlled-feed', publishedAt: new Date().toISOString(), records });
    } }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true });
    try {
      await context.route('**/*', route => route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort('blockedbyclient'));
      const page = await context.newPage();
      await page.goto(base);
      await page.locator(`[data-actor="${actor}"]`).click();
      assert.equal(await page.getByLabel('Source format', { exact: true }).locator('option:checked').textContent(), 'Independent publisher feed');
      await page.locator('#job_id-1').fill(registeredJob.url);
      if (canExport) {
        await page.getByRole('button', { name: 'Add URL', exact: true }).click();
        await page.locator('#job_id-2').fill(secondUrl);
      }
      const [reply] = await Promise.all([
        page.waitForResponse(response => response.url() === `${base}/api/actors/${actor}/run`),
        page.getByRole('button', { name: 'Run Actor', exact: true }).click(),
      ]);
      const submitted = { job_id: canExport ? [registeredJob.url, secondUrl] : [registeredJob.url] };
      assert.deepEqual(reply.request().postDataJSON(), submitted);
      assert.equal(reply.status(), 200);
      const result = await reply.json();
      assert.deepEqual(result.rows.map((row: { job_id: string }) => row.job_id), canExport ? [registeredJob.jobId, fixtureId] : [registeredJob.jobId]);
      assert.equal(result.rows[0].job_info.title, 'Publisher fixture 1');
      assert.equal(result.rows[0].source_provenance.origin, 'independent_publisher');
      await page.getByText('Source · Independent publisher feed', { exact: true }).waitFor();
      await page.locator('#result-json-mode').click();
      await page.getByText(/^Record 1 · Object/).click();
      await page.getByText(/^job_info · Object/).click();
      await page.getByText('Publisher fixture 1', { exact: false }).first().waitFor();
      const formats: string[] = [];
      if (canExport) {
        for (const format of ['json', 'jsonl', 'csv', 'tsv', 'xml', 'xlsx']) {
          await page.getByLabel('Export format', { exact: true }).selectOption(format);
          const pending = page.waitForEvent('download');
          await page.getByRole('button', { name: 'Export', exact: true }).click();
          if (format === 'xlsx') await page.getByRole('button', { name: 'Download Excel' }).click();
          const download = await pending;
          const name = resolve(output, download.suggestedFilename());
          await download.saveAs(name);
          const bytes = await readFile(name);
          const serialized = format === 'xlsx' ? strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']!) : bytes.toString();
          assert(serialized.includes(fixtureId));
          assert(serialized.includes('independent_publisher_feed'));
          if (format === 'json') assert.deepEqual(JSON.parse(serialized), result.rows);
          if (format === 'jsonl') assert.deepEqual(serialized.trim().split('\n').map(line => JSON.parse(line)), result.rows);
          formats.push(format);
        }
      } else {
        assert.equal(result.displayOnly, true);
        await page.getByText('Display only · Exports and run history are disabled for this source.', { exact: true }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export', exact: true }).count(), 0);
        await page.getByRole('button', { name: 'Run History', exact: true }).click();
        await page.getByText('No saved runs yet', { exact: true }).waitFor();
      }
      assert.equal(transportCalls, 1);
      verification.push({ controlledTransport: true, canExport, submitted, rows: result.rowCount, formats,
        source: result.source, credentialFree: true, realPublisherRequests: 0 });
    } finally {
      await context.close();
      await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done()));
    }
  }
} finally { await browser.close(); }
await writeFile(resolve(output, 'studio-controlled.json'), `${JSON.stringify(verification, null, 2)}\n`);
console.log('Chromium verified the controlled publisher route, identifier mapping, and export and retention controls.');
