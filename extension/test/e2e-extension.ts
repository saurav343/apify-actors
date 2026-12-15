import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { createServer } from '../../packages/backend/src/server.ts';
import { createBrowserServiceServer } from '../../packages/browser-service/src/server.ts';

const root = resolve(import.meta.dirname, '../..');
const extPath = resolve(root, 'dist-extension');
const outputDir = resolve(root, 'test-results/extension');
const downloadsDir = resolve(outputDir, 'downloads');

await mkdir(outputDir, { recursive: true });
await mkdir(downloadsDir, { recursive: true });
const userDataDir = await mkdtemp(resolve(tmpdir(), 'actor-studio-ext-p2-'));

const modeBServer = createBrowserServiceServer({
  approvedLocalTestHosts: ['127.0.0.1', 'localhost'],
});
await new Promise<void>(resolveListen => modeBServer.listen(0, '127.0.0.1', resolveListen));
const servicePort = (modeBServer.address() as AddressInfo).port;
const serviceUrl = `http://127.0.0.1:${servicePort}`;

const modeAServer = createServer({ browserServiceOrigin: serviceUrl });
await new Promise<void>(resolveListen => modeAServer.listen(0, '127.0.0.1', resolveListen));
const studioPort = (modeAServer.address() as AddressInfo).port;
const studioUrl = `http://127.0.0.1:${studioPort}`;

// Allow dynamically created ephemeral Studio origin on Mode B
const activeBServer = createBrowserServiceServer({
  studioOrigins: [studioUrl],
  approvedLocalTestHosts: ['127.0.0.1', 'localhost'],
});
await new Promise<void>(resolveClose => modeBServer.close(() => resolveClose()));
await new Promise<void>(resolveListen => activeBServer.listen(servicePort, '127.0.0.1', resolveListen));

async function launchExtensionBrowser() {
  const ctx = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1380, height: 940 },
    args: [
      `--disable-extensions-except=${extPath}`,
      `--load-extension=${extPath}`,
    ],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15_000 });
  return { ctx, sw, extensionId: new URL(sw.url()).hostname };
}

let context;
try {
  // 1. Verify minimized CSP (no 127.0.0.1:* wildcard, exact Mode B origin allowed)
  const studioHtmlRes = await fetch(studioUrl);
  const cspHeader = studioHtmlRes.headers.get('content-security-policy') ?? '';
  assert.ok(cspHeader.includes(serviceUrl), `Expected CSP connect-src to include exact "${serviceUrl}", got "${cspHeader}"`);
  assert.equal(cspHeader.includes('127.0.0.1:*'), false, 'CSP must not contain wildcard 127.0.0.1:*');

  const session1 = await launchExtensionBrowser();
  context = session1.ctx;
  const extensionId = session1.extensionId;
  assert.match(extensionId, /^[a-z]{32}$/u);

  const studioPage = await context.newPage();
  const studioErrors: string[] = [];
  studioPage.on('pageerror', err => studioErrors.push(err.message));

  await studioPage.addInitScript((url: string) => {
    window.localStorage.setItem('actor-studio:browser-service-url', url);
  }, serviceUrl);

  await studioPage.goto(studioUrl);
  await studioPage.getByText('Backend connected').waitFor({ timeout: 15_000 });
  await studioPage.locator('[data-actor="01-profile-detail"]').click();
  await studioPage.getByRole('heading', { level: 1, name: /Profile Detail/i }).waitFor();

  // Verify clean refined Browser Extension UI (no Phase 1 dropdown or controlled URL field in normal workflow)
  await studioPage.locator('#acq-mode-extension').click();
  await studioPage.getByText('Extension disconnected (not paired)').waitFor({ timeout: 10_000 });
  assert.equal(await studioPage.locator('#browser-execution-mode').count(), 0, 'Phase 1 dropdown should be removed from normal UI.');
  assert.equal(await studioPage.locator('#browser-target-url').isVisible(), false, 'Diagnostic URL override must stay hidden inside collapsed settings.');

  await studioPage.screenshot({ path: resolve(outputDir, 'p2-studio-clean-unpaired.png'), fullPage: true });

  // Pair extension cleanly via Studio pairing code -> Extension Popup
  await studioPage.getByRole('button', { name: 'Pair extension', exact: true }).click();
  const codeText = await studioPage.locator('.pairing-banner strong').textContent({ timeout: 10_000 });
  const codeMatch = /Pairing code:\s*([A-Z0-9]{6})/u.exec(codeText ?? '');
  assert.ok(codeMatch?.[1]);

  const popupPage = await context.newPage();
  const popupErrors: string[] = [];
  popupPage.on('pageerror', err => popupErrors.push(err.message));
  await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
  await popupPage.locator('#service-url-input').fill(serviceUrl);
  await popupPage.locator('#studio-url-input').fill(studioUrl);
  await popupPage.locator('#pairing-code-input').fill(codeMatch[1]);
  await popupPage.locator('#pair-btn').click();

  await popupPage.getByText('Connected to Actor Studio', { exact: true }).waitFor({ timeout: 10_000 });
  await popupPage.screenshot({ path: resolve(outputDir, 'p2-popup-connected.png') });

  // Verify Defect 2 Fix: Studio auto-syncs to "Extension connected" WITHOUT manual Refresh click,
  // and automatically hides the pairing banner and Pair extension button!
  await studioPage.bringToFront();
  await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 6_000 });
  assert.equal(await studioPage.getByRole('button', { name: 'Pair extension', exact: true }).count(), 0, 'Pair button should auto-hide after pairing.');
  assert.equal(await studioPage.locator('.pairing-banner').isVisible(), false, 'Pairing banner must auto-hide once paired.');

  // 2. Actor 01 full controlled extraction via normal input field ("controlled-aarav")
  await studioPage.locator('#username').fill('controlled-aarav');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  try {
    await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 20_000 });
  } catch (err) {
    const pairingState = await (await fetch(`${serviceUrl}/api/pairing`)).json();
    const uiStatus = await studioPage.locator('#input-status').textContent();
    await studioPage.screenshot({ path: resolve(outputDir, 'debug-actor01-fail.png'), fullPage: true });
    await popupPage.screenshot({ path: resolve(outputDir, 'debug-popup-fail.png') });
    process.stderr.write(`DEBUG ACTOR01 FAIL: uiStatus="${uiStatus}", modeB=${JSON.stringify(pairingState)}\n`);
    throw err;
  }
  await studioPage.getByText('Source · Browser Extension Controlled Sandbox').waitFor({ timeout: 10_000 });

  await studioPage.locator('summary', { hasText: /basic_info/i }).first().click();
  await studioPage.getByText('Aarav Mehta (Controlled Sandbox)').first().waitFor({ timeout: 10_000 });
  await studioPage.screenshot({ path: resolve(outputDir, 'p2-studio-actor01-controlled.png'), fullPage: true });

  // 3. Export all 6 formats for Actor 01 controlled extraction
  const exportFormats = ['json', 'jsonl', 'csv', 'tsv', 'xlsx', 'xml'] as const;
  const exportFormatSelect = studioPage.getByLabel('Export format', { exact: true });
  const exportBtn = studioPage.getByRole('button', { name: 'Export', exact: true });
  for (const fmt of exportFormats) {
    await exportFormatSelect.selectOption(fmt);
    const pendingDownload = studioPage.waitForEvent('download');
    await exportBtn.click();
    if (fmt === 'xlsx') {
      await studioPage.getByRole('dialog').getByRole('button', { name: 'Download Excel', exact: true }).click();
    }
    const download = await pendingDownload;
    const dest = resolve(downloadsDir, `actor01-browser.${fmt}`);
    await download.saveAs(dest);
    const bytes = await readFile(dest);
    assert.ok(bytes.length > 40, `Expected non-empty ${fmt} export file.`);
    if (fmt === 'json') {
      const parsed = JSON.parse(bytes.toString('utf8')) as { basic_info?: { fullname?: string } }[];
      assert.equal(parsed[0]?.basic_info?.fullname, 'Aarav Mehta (Controlled Sandbox)');
    } else if (fmt === 'xlsx') {
      const unzipped = unzipSync(new Uint8Array(bytes));
      const sheetXml = strFromU8(unzipped['xl/worksheets/sheet1.xml']!);
      assert.ok(sheetXml.includes('Aarav Mehta (Controlled Sandbox)'));
    } else {
      assert.ok(bytes.toString('utf8').includes('Aarav Mehta (Controlled Sandbox)'));
    }
  }

  // 4. Verify unauthorized external LinkedIn URL is rejected explicitly with SOURCE_NOT_AUTHORIZED
  await studioPage.locator('#username').fill('https://www.linkedin.com/in/example-user/');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.locator('#input-status.input-error').waitFor({ timeout: 10_000 });
  const errMsg = await studioPage.locator('#input-status').textContent();
  assert.match(errMsg ?? '', /SOURCE_NOT_AUTHORIZED/u);
  const outputStatus = studioPage.locator('.stat', { hasText: 'Status' }).locator('dd');
  await studioPage.getByText('No records returned', { exact: true }).waitFor({ timeout: 10_000 });
  assert.equal(await outputStatus.textContent(), 'Failed');
  assert.equal(await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent(), '0');
  assert.match(await studioPage.locator('#results-body [role="alert"]').textContent() ?? '', /SOURCE_NOT_AUTHORIZED/u);
  assert.equal(await studioPage.locator('#results-actions button:enabled').count(), 0);

  // 5. Verify multiple Actor families via Mode B:
  //    - Actor 02 Company Detail (controlled-acme)
  //    - Actor 05 Profile Batch ([controlled-aarav, controlled-priya] multi-tab extraction)
  //    - Actor 14 Job Search (table extraction via "controlled engineer")
  //    - Actor 19 Post Engagements (nested comments & replies via "900001")
  const familyCases: { actorId: string; fill: () => Promise<void>; expectText: string }[] = [
    {
      actorId: '02-company-detail',
      fill: async () => { await studioPage.locator('#identifier-1').fill('controlled-acme'); },
      expectText: 'Veridian Controlled Labs',
    },
    {
      actorId: '05-profile-batch',
      fill: async () => {
        await studioPage.locator('#usernames-1').fill('controlled-aarav');
        await studioPage.getByRole('button', { name: 'Add URL', exact: true }).click();
        await studioPage.locator('#usernames-2').fill('controlled-priya');
      },
      expectText: 'controlled-priya',
    },
    {
      actorId: '14-jobs-search',
      fill: async () => { await studioPage.locator('#keywords').fill('controlled engineer'); },
      expectText: 'Controlled Systems Engineer',
    },
    {
      actorId: '19-post-engagements',
      fill: async () => { await studioPage.locator('#postIds-1').fill('900001'); },
      expectText: 'Priya Nair',
    },
  ];

  for (const tc of familyCases) {
    await studioPage.locator(`[data-actor="${tc.actorId}"]`).click();
    await studioPage.locator('#acq-mode-extension').click();
    await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 10_000 });
    await tc.fill();
    await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
    await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 25_000 });
    await studioPage.getByLabel('Export format', { exact: true }).selectOption('json');
    const pendingJson = studioPage.waitForEvent('download');
    await studioPage.getByRole('button', { name: 'Export', exact: true }).click();
    const jsonDownload = await pendingJson;
    const familyPath = resolve(downloadsDir, `${tc.actorId}-browser.json`);
    await jsonDownload.saveAs(familyPath);
    const jsonBody = await readFile(familyPath, 'utf8');
    assert.ok(
      jsonBody.includes(tc.expectText),
      `Expected ${tc.actorId} export to contain "${tc.expectText}", got ${jsonBody.slice(0, 300)}`,
    );
    if (tc.actorId === '05-profile-batch') {
      const parsedBatch = JSON.parse(jsonBody) as [{
        totalProcessed: number;
        totalFailed: number;
        results: Record<string, { basic_info?: { fullname?: string } }>;
      }];
      assert.equal(parsedBatch[0].totalProcessed, 2);
      assert.equal(parsedBatch[0].totalFailed, 0);
      assert.equal(parsedBatch[0].results['controlled-aarav']?.basic_info?.fullname, 'Aarav Mehta (Controlled Sandbox)');
      assert.equal(parsedBatch[0].results['controlled-priya']?.basic_info?.fullname, 'Priya Nair (Controlled Sandbox)');
      await studioPage.screenshot({ path: resolve(outputDir, 'p2-fix-actor05-batch-succeeded.png'), fullPage: true });

      // Verify Total records card accurately displays "2" (actual processed profiles, not "1" wrapper)
      const totalCardVal = await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent();
      assert.equal(totalCardVal?.trim(), '2');
    }
  }

  // 5b. Defect 1 Mixed Partial & All-Failed status regression tests for Actor 05:
  //     Mixed (1 succeeded + 1 missing) -> Status: "Partial", Total records: "1"
  await studioPage.locator('[data-actor="05-profile-batch"]').click();
  await studioPage.locator('#acq-mode-extension').click();
  await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 6_000 });
  await studioPage.locator('#usernames-1').fill('controlled-aarav');
  await studioPage.getByRole('button', { name: 'Add URL', exact: true }).click();
  await studioPage.locator('#usernames-2').fill('controlled-missing');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Partial', { exact: true }).waitFor({ timeout: 25_000 });
  assert.equal((await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent())?.trim(), '1');

  // All failed (0 succeeded + 2 missing) -> Status: "Failed", Total records: "0"
  await studioPage.locator('#usernames-1').fill('controlled-missing-a');
  await studioPage.locator('#usernames-2').fill('controlled-missing-b');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Failed', { exact: true }).waitFor({ timeout: 25_000 });
  assert.equal((await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent())?.trim(), '0');
  await studioPage.screenshot({ path: resolve(outputDir, 'p2-fix-actor05-all-failed.png'), fullPage: true });

  // 6. Verify Extension Restart & Connection Recovery:
  //    Close persistent Chromium context (simulates browser/extension restart), re-open SAME userDataDir,
  //    and confirm extension reconnects WITHOUT re-pairing and executes Actor 01!
  await context.close();
  context = undefined;

  const session2 = await launchExtensionBrowser();
  context = session2.ctx;
  const popupPage2 = await context.newPage();
  await popupPage2.goto(`chrome-extension://${session2.extensionId}/popup.html`);
  await popupPage2.getByText('Connected to Actor Studio', { exact: true }).waitFor({ timeout: 15_000 });

  const studioPage2 = await context.newPage();
  await studioPage2.addInitScript((url: string) => {
    window.localStorage.setItem('actor-studio:browser-service-url', url);
  }, serviceUrl);
  await studioPage2.goto(studioUrl);
  await studioPage2.getByText('Backend connected').waitFor({ timeout: 15_000 });
  await studioPage2.locator('[data-actor="01-profile-detail"]').click();
  await studioPage2.locator('#acq-mode-extension').click();
  await studioPage2.getByText('Extension connected', { exact: true }).waitFor({ timeout: 10_000 });
  await studioPage2.locator('#username').fill('controlled-priya');
  await studioPage2.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage2.getByText('Succeeded', { exact: true }).waitFor({ timeout: 20_000 });
  await studioPage2.locator('summary', { hasText: /basic_info/i }).first().click();
  await studioPage2.getByText('Priya Nair (Controlled Sandbox)').first().waitFor({ timeout: 10_000 });

  // 7. Revoke pairing cleanly via Extension Popup
  await popupPage2.locator('#settings-toggle-btn').click();
  await popupPage2.locator('#disconnect-btn').click();
  await popupPage2.getByText('Not paired', { exact: true }).waitFor({ timeout: 10_000 });

  assert.deepEqual(studioErrors, []);
  assert.deepEqual(popupErrors, []);
  process.stdout.write(`Phase 2 E2E passed: CSP minimized, Actor 01 + 4 Actor families extracted in real Chrome tabs, 6 export formats verified, extension restart recovery passed, 0 page errors.\n`);
} finally {
  if (context) await context.close();
  await Promise.all([
    new Promise<void>(resolveClose => modeAServer.close(() => resolveClose())),
    new Promise<void>(resolveClose => activeBServer.close(() => resolveClose())),
  ]);
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
}
