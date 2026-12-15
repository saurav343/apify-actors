import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../packages/backend/src/server.ts';
import { createBrowserServiceServer } from '../packages/browser-service/src/server.ts';

const root = resolve(import.meta.dirname, '..');
const extPath = resolve(root, 'dist-extension');
const outDir = resolve(root, 'test-results/live-platform');
await mkdir(outDir, { recursive: true });
const userDataDir = await mkdtemp(resolve(tmpdir(), 'actor-studio-live-'));

const modeBInit = createBrowserServiceServer({ approvedLocalTestHosts: ['127.0.0.1', 'localhost'] });
await new Promise<void>(r => modeBInit.listen(0, '127.0.0.1', r));
const servicePort = (modeBInit.address() as AddressInfo).port;
const serviceUrl = `http://127.0.0.1:${servicePort}`;
await new Promise<void>(r => modeBInit.close(() => r()));

const modeAServer = createServer({ browserServiceOrigin: serviceUrl });
await new Promise<void>(r => modeAServer.listen(0, '127.0.0.1', r));
const studioPort = (modeAServer.address() as AddressInfo).port;
const studioUrl = `http://127.0.0.1:${studioPort}`;

const modeBServer = createBrowserServiceServer({
  studioOrigins: [studioUrl],
  approvedLocalTestHosts: ['127.0.0.1', 'localhost'],
});
await new Promise<void>(r => modeBServer.listen(servicePort, '127.0.0.1', r));

const TEST_LINKEDIN_URLS = [
  'https://www.linkedin.com/in/ashmeet-verma-063a8b318/',
  'https://www.linkedin.com/in/prabhjotsingh9478/',
  'https://www.linkedin.com/in/prince-tanwar-b5b045417/',
];

let context;
try {
  // 1. Live HTTP protocol probes (no auth bypass, read-only public unauthenticated status)
  const platformProbes: Record<string, unknown>[] = [];
  for (const url of [
    ...TEST_LINKEDIN_URLS,
    'https://x.com/microsoft',
    'https://www.facebook.com/Microsoft',
    'https://www.instagram.com/microsoft/',
    'https://www.wikidata.org/wiki/Q2283',
    'https://www.wikidata.org/wiki/Q937',
  ]) {
    const resp = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'Mozilla/5.0' } });
    const html = await resp.text().catch(() => '');
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? '';
    platformProbes.push({
      url,
      finalUrl: resp.url,
      status: resp.status,
      title,
      hasJsonLd: /application\/ld\+json/iu.test(html),
      hasWikibaseStatements: /wikibase-statementgroupview/iu.test(html),
    });
  }

  // 2. Launch real Chromium with unpacked Chrome MV3 Extension
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1380, height: 940 },
    args: [
      `--disable-extensions-except=${extPath}`,
      `--load-extension=${extPath}`,
    ],
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15_000 });
  const extensionId = new URL(sw.url()).hostname;

  const studioPage = await context.newPage();
  const pageErrors: string[] = [];
  studioPage.on('pageerror', e => pageErrors.push(e.message));
  await studioPage.addInitScript((url: string) => {
    window.localStorage.setItem('actor-studio:browser-service-url', url);
  }, serviceUrl);

  await studioPage.goto(studioUrl);
  await studioPage.getByText('Backend connected').waitFor({ timeout: 15_000 });

  // Pair extension
  await studioPage.locator('[data-actor="01-profile-detail"]').click();
  await studioPage.locator('#acq-mode-extension').click();
  await studioPage.getByRole('button', { name: 'Pair extension', exact: true }).click();
  const codeText = await studioPage.locator('.pairing-banner strong').textContent({ timeout: 10_000 });
  const code = /Pairing code:\s*([A-Z0-9]{6})/u.exec(codeText ?? '')?.[1];
  assert.ok(code);

  const popupPage = await context.newPage();
  await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
  await popupPage.locator('#service-url-input').fill(serviceUrl);
  await popupPage.locator('#studio-url-input').fill(studioUrl);
  await popupPage.locator('#pairing-code-input').fill(code);
  await popupPage.locator('#pair-btn').click();
  await popupPage.getByText('Connected to Actor Studio', { exact: true }).waitFor({ timeout: 10_000 });
  await studioPage.bringToFront();
  await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 6_000 });

  // 3. Test supplied LinkedIn profile URLs in Actor 01 (must accept valid URL syntax, enforce SOURCE_NOT_AUTHORIZED)
  const linkedinTestResults: Record<string, unknown>[] = [];
  for (const profileUrl of TEST_LINKEDIN_URLS) {
    await studioPage.locator('#username').fill(profileUrl);
    await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
    const errText = await studioPage.locator('#input-status.input-error').textContent({ timeout: 10_000 });
    assert.ok(errText?.includes('SOURCE_NOT_AUTHORIZED'), `Expected honest SOURCE_NOT_AUTHORIZED for ${profileUrl}, got: ${errText}`);
    linkedinTestResults.push({
      profileUrl,
      inputValidationAccepted: true,
      modeBResult: 'BLOCKED (403 SOURCE_NOT_AUTHORIZED)',
      uiErrorMessage: errText?.trim(),
    });
  }
  await studioPage.screenshot({ path: resolve(outDir, 'linkedin-honest-blocker.png'), fullPage: true });

  // 4. Genuine Live Actor 01 Extraction (wikidata:Q937 — Albert Einstein, CC0 Public Domain)
  await studioPage.locator('#username').fill('wikidata:Q937');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 45_000 });
  const actor01Caption = (await studioPage.locator('.source-caption', { hasText: /^Source\s*·/u }).textContent({ timeout: 5_000 }))?.trim();
  assert.equal(actor01Caption, 'Source · Wikidata Public Entity (www.wikidata.org · CC0)');
  await studioPage.screenshot({ path: resolve(outDir, 'live-actor01-wikidata-q937.png'), fullPage: true });

  await studioPage.getByLabel('Export format', { exact: true }).selectOption('json');
  const dl01 = studioPage.waitForEvent('download');
  await studioPage.getByRole('button', { name: 'Export', exact: true }).click();
  const a01JsonPath = resolve(outDir, 'live-actor01-q937.json');
  await (await dl01).saveAs(a01JsonPath);
  const a01Rows = JSON.parse(await readFile(a01JsonPath, 'utf8')) as Record<string, unknown>[];
  const a01 = a01Rows[0]!;
  const a01Basic = a01['basic_info'] as Record<string, unknown>;
  assert.equal(a01Basic['fullname'], 'Albert Einstein');
  assert.ok(typeof a01Basic['headline'] === 'string' && a01Basic['headline'].length > 0);
  assert.ok(Array.isArray(a01['experience']) && a01['experience'].length >= 1, 'Expected live Wikidata employers in experience[]');
  assert.ok(Array.isArray(a01['education']) && a01['education'].length >= 1, 'Expected live Wikidata education[]');
  assert.equal(a01Basic['profile_url'], undefined, 'Must never set profile_url for non-LinkedIn URL');
  assert.equal((a01['source_provenance'] as Record<string, unknown>)['sourceLabel'], 'Wikidata Public Entity (www.wikidata.org · CC0)');

  // 5. Genuine Live Actor 02 Extraction (wikidata:Q2283 — Microsoft, CC0 Public Domain, Rich Statements + Source Label Fix)
  await studioPage.locator('[data-actor="02-company-detail"]').click();
  await studioPage.locator('#acq-mode-extension').click();
  await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 8_000 });
  await studioPage.locator('#identifier-1').fill('wikidata:Q2283');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 45_000 });
  const actor02Caption = (await studioPage.locator('.source-caption', { hasText: /^Source\s*·/u }).textContent({ timeout: 5_000 }))?.trim();
  assert.equal(actor02Caption, 'Source · Wikidata Public Entity (www.wikidata.org · CC0)');
  await studioPage.screenshot({ path: resolve(outDir, 'live-actor02-wikidata-q2283.png'), fullPage: true });

  await studioPage.getByLabel('Export format', { exact: true }).selectOption('json');
  const dl02 = studioPage.waitForEvent('download');
  await studioPage.getByRole('button', { name: 'Export', exact: true }).click();
  const a02JsonPath = resolve(outDir, 'live-actor02-q2283.json');
  await (await dl02).saveAs(a02JsonPath);
  const a02Rows = JSON.parse(await readFile(a02JsonPath, 'utf8')) as Record<string, unknown>[];
  const a02 = a02Rows[0]!;
  const a02Basic = a02['basic_info'] as Record<string, unknown>;
  const a02Stats = a02['stats'] as Record<string, unknown> | undefined;
  const a02Loc = a02['locations'] as Record<string, unknown> | undefined;
  assert.equal(a02Basic['name'], 'Microsoft');
  assert.equal(a02Basic['website'], 'https://www.microsoft.com/');
  assert.equal(a02Basic['founded_year'], 1975);
  assert.ok(Array.isArray(a02Basic['industries']) && a02Basic['industries'].length >= 1);
  assert.equal(a02Basic['linkedin_url'], undefined);
  assert.ok(typeof a02Stats?.['employee_count'] === 'number' && a02Stats['employee_count'] > 100_000);
  assert.ok(a02Loc?.['headquarters'], 'Expected locations.headquarters extracted live from Wikidata');
  assert.equal((a02['source_provenance'] as Record<string, unknown>)['sourceLabel'], 'Wikidata Public Entity (www.wikidata.org · CC0)');

  assert.deepEqual(pageErrors, []);

  const report = {
    verifiedAt: new Date().toISOString(),
    sourceLabelDefectFixed: {
      actor01Caption,
      actor02Caption,
      expected: 'Source · Wikidata Public Entity (www.wikidata.org · CC0)',
    },
    platformProbes,
    linkedinTestResults,
    liveExternalEntities: {
      actor01WikidataQ937: {
        fullname: a01Basic['fullname'],
        headline: a01Basic['headline'],
        experienceCount: (a01['experience'] as unknown[]).length,
        educationCount: (a01['education'] as unknown[]).length,
        sourceUrl: (a01['source_provenance'] as Record<string, unknown>)['sourceUrl'],
        sourceLabel: (a01['source_provenance'] as Record<string, unknown>)['sourceLabel'],
      },
      actor02WikidataQ2283: {
        name: a02Basic['name'],
        website: a02Basic['website'],
        founded_year: a02Basic['founded_year'],
        industries: a02Basic['industries'],
        employee_count: a02Stats?.['employee_count'],
        headquarters: a02Loc?.['headquarters'],
        linkedinUrlPresent: a02Basic['linkedin_url'] !== undefined,
        sourceUrl: (a02['source_provenance'] as Record<string, unknown>)['sourceUrl'],
        sourceLabel: (a02['source_provenance'] as Record<string, unknown>)['sourceLabel'],
      },
    },
  };
  await writeFile(resolve(outDir, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
  process.stdout.write(
    `Live platform verification passed: source-label fix verified ("${actor02Caption}"), Actor 01 (Q937) + Actor 02 (Q2283) live Wikidata extraction & exports verified, 3 supplied LinkedIn profiles honestly blocked cleanly.\n`,
  );
} finally {
  if (context) await context.close();
  await Promise.all([
    new Promise<void>(r => modeAServer.close(() => r())),
    new Promise<void>(r => modeBServer.close(() => r())),
  ]);
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
}
