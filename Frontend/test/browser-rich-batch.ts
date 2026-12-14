import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../../packages/backend/src/server.ts';
import { richProfileBatchFixture } from '../../packages/core/test/fixtures.ts';

const output = resolve('test-results/batch-automation');
await mkdir(output, { recursive: true });
const fixture = richProfileBatchFixture();
const bytes = Buffer.from(JSON.stringify(fixture));
const server = createServer();
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1040 } });
  const requests: number[] = [];
  const responses: number[] = [];
  const errors: string[] = [];
  const runUrl = `${base}/api/actors/05-profile-batch/run`;
  page.on('request', request => {
    if (request.url() === runUrl) requests.push(request.postDataBuffer()?.length ?? 0);
  });
  page.on('response', response => { if (response.url() === runUrl) responses.push(response.status()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.getByRole('heading', { name: 'Profile Batch', exact: true }).waitFor();
  await page.locator('#json-mode').click();
  await page.locator('#input-body input[type=file]').setInputFiles({ name: 'synthetic-rich-batch.json', mimeType: 'application/json', buffer: bytes });
  await page.waitForFunction(size => (document.querySelector<HTMLTextAreaElement>('#request-json')?.value.length ?? 0) >= size, bytes.length);
  await page.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await page.getByText('Succeeded', { exact: true }).waitFor();
  await page.getByRole('cell', { name: '1000', exact: true }).waitFor();
  assert.ok(requests.length > 1 && requests.every(size => size > 0 && size <= 8 * 1024 * 1024));
  assert.deepEqual(responses, requests.map(() => 200));
  await page.getByText('Run logs', { exact: true }).click();
  await page.locator('#results-heading').scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(output, 'rich-batch.png') });
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const download = await pending;
  const pathname = resolve(output, 'rich-batch-results.json');
  await download.saveAs(pathname);
  const [result] = JSON.parse(await readFile(pathname, 'utf8')) as [
    { totalProcessed: number; totalFailed: number; results: Record<string, { basic_info: { about: string } }> },
  ];
  assert.deepEqual(Object.keys(result.results), fixture.usernames);
  for (const [index, username] of fixture.usernames.entries()) {
    assert.equal(result.results[username]?.basic_info.about, fixture.sourceData.profiles[index]!.basic_info.about);
  }
  assert.equal(result.totalProcessed, 1000);
  assert.equal(result.totalFailed, 0);
  assert.deepEqual(errors, []);
  await writeFile(resolve(output, 'browser.json'), JSON.stringify({
    status: 'SYNTHETIC_TEST_PASSED', inputBytes: bytes.length, requests, responses,
    processed: result.totalProcessed, failed: result.totalFailed, matchedEveryRecord: true,
  }, null, 2));
  console.log(`Chrome uploaded ${bytes.length} bytes, submitted ${requests.length} requests and exported ${result.totalProcessed} matched profiles.`);
} finally {
  await browser?.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
