import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { chromium } from 'playwright';
import { strFromU8, unzipSync } from 'fflate';
import { createServer } from '../../packages/backend/src/server.ts';
import { definitions } from '../../packages/backend/src/catalog.ts';
import { smokeFixtures } from '../../packages/core/test/fixtures.ts';
import { deepContractInputs, postId, profile } from '../../packages/core/test/deep-contract-fixtures.ts';
import { loadManifest, saveManifest, workspace } from '../../scripts/portfolio.ts';
import { formFields } from '../src/input.ts';
import type { Schema } from '../src/input.ts';

const output = resolve(process.argv[2] ?? 'test-results/actor-studio');
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
let browser;
const checks: string[] = [];
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const observedRuns: { input: Record<string, unknown>; url: string }[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith(`${base}/`) && !request.url().startsWith('blob:')) externalRequests.push(request.url());
    if (request.method() === 'POST' && request.url().endsWith('/run')) {
      observedRuns.push({ input: request.postDataJSON() as Record<string, unknown>, url: request.url() });
    }
  });
  await page.goto(base);
  await page.getByText('Backend connected').waitFor();
  await page.locator('#usernames-1').waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  assert.ok(await page.evaluate(() => document.fonts.check('14px Inter')));
  await page.screenshot({ path: resolve(output, 'desktop.png'), fullPage: true });
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').textContent(), 'Skip to workspace');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'main');

  const runButton = page.getByRole('button', { name: 'Run Actor', exact: true });
  assert.equal(await page.getByLabel('Source format', { exact: true }).inputValue(), 'linkedin');
  await page.locator('#usernames-1').fill('selector-only-fixture');
  await runButton.click();
  await page.getByRole('alert').filter({ hasText: 'LIVE_SOURCE_BLOCKED' }).waitFor();
  assert.equal(observedRuns.length, 1);
  assert.equal(Object.hasOwn(observedRuns[0]!.input, 'sourceData'), false);
  observedRuns.length = 0;
  checks.push('Studio default LinkedIn mode submitted selectors only and displayed the real API blocker.');
  const choose = async (id: string) => {
    await page.locator(`[data-actor="${id}"]`).click();
    await page.getByLabel('Source format', { exact: true }).selectOption('sourceData');
    await page.getByLabel('Source JSON', { exact: true }).waitFor();
  };
  await page.getByRole('searchbox', { name: 'Actors', exact: true }).fill('batch');
  assert.equal(await page.locator('[data-actor]').count(), 3);
  await page.getByRole('searchbox', { name: 'Actors', exact: true }).clear();
  assert.equal(await page.locator('[data-actor]').count(), 20);
  for (const [id, definition] of definitions) {
    await choose(id);
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), String(definition.inputSchema['title']).replace(/^Scoped /, ''));
    const fixture = smokeFixtures[Number(id.slice(0, 2))]!;
    const advanced = page.getByText('Advanced options', { exact: true });
    if (await advanced.count()) await advanced.click();
    for (const field of formFields(definition.inputSchema as Schema)) {
      if (field.source) continue;
      const control = page.locator(field.schema.type === 'array' ? `#${field.name}-1` : `#${field.name}`);
      assert.equal(await control.count(), 1);
      const value = fixture[field.name];
      if (value === undefined) continue;
      if (field.schema.enum) await control.selectOption(String(value));
      else await control.fill(String(Array.isArray(value) ? value[0] : value));
    }
    await page.getByLabel('Source JSON', { exact: true }).fill(JSON.stringify(fixture['sourceData']));
    await runButton.click();
    await page.getByText('Succeeded', { exact: true }).waitFor();
    assert.equal(observedRuns.at(-1)?.url, `${base}/api/actors/${id}/run`);
  }
  assert.equal(observedRuns.length, 20);
  checks.push('All 20 schema-generated forms submitted authorized synthetic inputs to the actual local backend and succeeded.');

  await choose('05-profile-batch');
  assert.equal(await page.locator('#usernames-1').inputValue(), String((smokeFixtures[5]!['usernames'] as string[])[0]));
  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await page.getByRole('button', { name: 'Add URL', exact: true }).click();
  await page.locator('#usernames-2').fill('https://fake.test/in/member');
  await page.getByText('Enter a valid LinkedIn profile URL.', { exact: true }).waitFor();
  await runButton.click();
  await page.locator('#input-status.input-error').waitFor();
  assert.equal(observedRuns.length, 20);
  await page.getByRole('button', { name: 'Remove identifier 2', exact: true }).click();
  await page.getByRole('button', { name: 'Bulk add', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Paste values').fill('example-fixture-member\nexample-fixture-member');
  await dialog.getByRole('button', { name: 'Add values' }).click();
  await page.getByRole('button', { name: 'Remove duplicates', exact: true }).click();
  assert.equal(await page.locator('.array-row').count(), 1);
  await page.getByRole('button', { name: 'Bulk add', exact: true }).click();
  await dialog.locator('input[type=file]').setInputFiles({ name: 'profiles.csv', mimeType: 'text/csv', buffer: Buffer.from('username,notes\r\nsecond-fixture,example\r\n') });
  assert.equal(await page.locator('#usernames-2').inputValue(), 'second-fixture');
  const secondProfile = { basic_info: { public_identifier: 'second-fixture', first_name: 'José 明', current_company_urn: '7000000000000000001',
    headline: 'Quotes "here", comma\nand newline & <tag>' } };
  const source = smokeFixtures[5]!['sourceData'] as { profiles: unknown[] };
  await page.locator('#input-body input[type=file]').setInputFiles({ name: 'source.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ profiles: [...source.profiles, secondProfile] })) });
  await page.getByText('Source supplied', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Preview input' }).click();
  assert.match(await dialog.locator('pre').innerText(), /second-fixture/);
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await page.locator('#json-mode').click();
  assert.match(await page.getByLabel('Request JSON').inputValue(), /second-fixture/);
  await page.locator('#form-mode').click();
  assert.equal(await page.locator('#usernames-2').inputValue(), 'second-fixture');
  await runButton.click();
  await page.getByText('Succeeded', { exact: true }).waitFor();
  await page.getByRole('searchbox', { name: 'Search results' }).fill('does-not-exist');
  await page.getByText('No matching records', { exact: true }).waitFor();
  await page.getByRole('searchbox', { name: 'Search results' }).clear();
  await page.getByRole('checkbox', { name: 'Select row 1', exact: true }).check();
  await page.locator('#result-json-mode').click();
  await page.getByText('Record 1 · Object', { exact: false }).click();
  await page.getByText('totalProcessed:', { exact: false }).waitFor();
  await page.locator('#table-mode').click();
  checks.push('Dynamic rows, paste, CSV file import, deduplication, URL validation, request preview, source upload, Form/JSON round trip and result search passed.');

  await page.getByRole('button', { name: 'Fields', exact: true }).click();
  await dialog.getByLabel('Rename totalProcessed', { exact: true }).fill('Processed profiles');
  await dialog.getByRole('button', { name: 'Move totalProcessed up' }).click();
  await dialog.getByRole('button', { name: 'Apply fields' }).click();
  await page.getByLabel('Export rows', { exact: true }).selectOption('selected');
  const beforeExports = observedRuns.length;
  for (const type of ['json', 'csv', 'jsonl', 'tsv', 'xml', 'xlsx']) {
    await page.getByLabel('Export format', { exact: true }).selectOption(type);
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    if (type === 'xlsx') {
      await dialog.getByRole('checkbox', { name: 'results', exact: true }).check();
      await dialog.getByRole('button', { name: 'Download Excel' }).click();
    }
    const download = await pending;
    assert.equal(download.suggestedFilename(), `05-profile-batch-results.${type}`);
    const filename = resolve(output, download.suggestedFilename());
    await download.saveAs(filename);
    const data = await readFile(filename);
    if (type === 'xlsx') {
      const archive = unzipSync(data);
      assert.match(strFromU8(archive['xl/workbook.xml']!), /1 results/);
      assert.match(strFromU8(archive['xl/worksheets/sheet1.xml']!), /Processed profiles/);
      assert.doesNotMatch(strFromU8(archive['xl/worksheets/sheet2.xml']!), /<f>/);
    } else {
      assert.match(data.toString(), /Processed profiles/);
      assert.match(data.toString(), /second-fixture/);
    }
  }
  await page.getByLabel('Export format', { exact: true }).selectOption('json');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await page.getByText('Copied export data.').waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Processed profiles/);
  assert.equal(observedRuns.length, beforeExports);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: resolve(output, 'results.png'), fullPage: true });
  checks.push('Selected-row downloads in all six formats, custom field renaming/reordering, native Excel worksheets and clipboard copy passed.');

  await page.reload();
  await page.getByRole('button', { name: 'Run History', exact: true }).click();
  await page.getByRole('button', { name: 'Open results', exact: true }).first().click();
  await page.getByText('Succeeded', { exact: true }).waitFor();
  await page.getByText('Run logs', { exact: true }).click();
  await page.getByText('authorized_json', { exact: false }).waitFor();
  await choose('01-profile-detail');
  await page.getByLabel('Run multiple identifiers separately').check();
  await page.locator('#username-1').fill('example-fixture-member');
  await page.getByRole('button', { name: 'Add URL', exact: true }).click();
  await page.locator('#username-2').fill('second-fixture');
  await page.getByLabel('Source JSON', { exact: true }).fill(JSON.stringify({ profiles: [...source.profiles, secondProfile] }));
  const prior = observedRuns.length;
  await runButton.click();
  await page.getByText('Succeeded', { exact: true }).waitFor();
  assert.deepEqual(observedRuns.slice(prior).map(run => run.input['username']), ['example-fixture-member', 'second-fixture']);
  await page.getByLabel('Run multiple identifiers separately').uncheck();
  await page.getByLabel('Profile URL or username', { exact: false }).fill('example-html-member');
  await page.getByLabel('Source format').selectOption('sourceHtml');
  await page.getByLabel('Source HTML', { exact: true }).fill('<link rel="canonical" href="https://www.linkedin.com/in/example-html-member/">' +
    '<script type="application/ld+json">{"@type":"Person","name":"Example HTML Member","jobTitle":"Engineer"}</script>');
  await runButton.click();
  await page.getByText('Succeeded', { exact: true }).waitFor();
  assert.match(JSON.stringify(observedRuns.at(-1)?.input), /example-html-member/);
  await page.getByLabel('Source format').selectOption('sourceData');
  await page.getByLabel('Source JSON', { exact: true }).fill('{}');
  await runButton.click();
  await page.getByText('Failed', { exact: true }).waitFor();
  await page.getByRole('alert').filter({ hasText: 'SOURCE_SCOPE_UNAVAILABLE' }).waitFor();
  checks.push('Run history persisted across reload, logs opened, scalar inputs used separate requests, supplied HTML executed, and backend errors surfaced in the workspace.');

  await choose('05-profile-batch');
  await page.locator('#usernames-1').fill('second-fixture');
  await page.getByRole('button', { name: 'Add URL', exact: true }).click();
  await page.locator('#usernames-2').fill('synthetic-absent');
  await page.getByLabel('Source JSON', { exact: true }).fill(JSON.stringify({ profiles: [secondProfile] }));
  await runButton.click();
  await page.getByText('Partial', { exact: true }).waitFor();
  await page.getByRole('alert').filter({ hasText: '1 processed, 1 failed' }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: resolve(output, 'partial-batch.png'), fullPage: true });
  checks.push('An HTTP-successful batch with one missing profile displayed Partial and kept the matched result.');

  await choose('09-profile-posts');
  await page.locator('#username').fill(profile);
  await page.getByLabel('Source JSON', { exact: true }).fill(JSON.stringify(deepContractInputs[9]!['sourceData']));
  const profilePostsRun = page.waitForResponse(response => response.url() === `${base}/api/actors/09-profile-posts/run` && response.request().method() === 'POST');
  await runButton.click();
  const profilePostsResponse = await profilePostsRun;
  assert.equal(profilePostsResponse.status(), 200);
  const result = await profilePostsResponse.json();
  assert.equal(result.rows[0].data.posts[0].urn, postId);
  assert.equal(result.rows[0].data.posts[0].document.page_count, 4);
  assert.equal(result.rows[0].data.posts[0].stats.comments, 0);
  await page.getByText('Succeeded', { exact: true }).waitFor();
  checks.push('A rich Profile Posts run retained the original string ID, document page count and zero comments in Studio.');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Actors', exact: true }).click();
  await choose('05-profile-batch');
  assert.equal(await page.locator('#menu').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: resolve(output, 'mobile.png'), fullPage: true });
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(pageErrors, []);
  checks.push('Responsive mobile navigation, local Inter font, no remote requests and no browser errors.');
  await writeFile(resolve(output, 'browser-report.json'), JSON.stringify({ status: 'PASSED', checks }, null, 2));
  const manifest = loadManifest();
  manifest.studio = {
    entry: 'Frontend/index.html', start: 'npm run start:app', browserStatus: 'SYNTHETIC_TEST_PASSED',
    evidence: relative(workspace, resolve(output, 'browser-report.json')).replaceAll('\\', '/'),
  };
  for (const actor of manifest.actors) actor.studioFormStatus = 'SYNTHETIC_TEST_PASSED';
  saveManifest(manifest);
  for (const check of checks) console.log(check);
} finally {
  await browser?.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
