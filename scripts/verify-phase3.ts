import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { definitions } from '../packages/backend/src/catalog.ts';
import { createServer } from '../packages/backend/src/server.ts';
import { createBrowserServiceServer } from '../packages/browser-service/src/server.ts';

type ExportFormat = 'json' | 'jsonl' | 'csv' | 'tsv' | 'xlsx' | 'xml';
const EXPORT_FORMATS: readonly ExportFormat[] = ['json', 'jsonl', 'csv', 'tsv', 'xlsx', 'xml'];

const root = resolve(import.meta.dirname, '..');
const extPath = resolve(root, 'dist-extension');
const outDir = resolve(root, 'test-results/phase3');
const exportsDir = resolve(outDir, 'exports');

await mkdir(outDir, { recursive: true });
await mkdir(exportsDir, { recursive: true });
const userDataDir = await mkdtemp(resolve(tmpdir(), 'actor-studio-p3-'));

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

interface FormatExportProof {
  bytes: number;
  verified: boolean;
  file: string;
}

interface ActorMatrixEntry {
  actorId: string;
  browserControlledStatus: 'PASSED' | 'FAILED';
  recordCount: number;
  durationMs: number;
  sourceLabel: string;
  exportsVerified: Record<ExportFormat, FormatExportProof>;
  error?: string;
}

interface BatchBenchmarkResult {
  name: string;
  targetsRequested: number;
  concurrencySetting: number;
  durationMs: number;
  status: string;
  totalProcessed: number;
  totalFailed: number;
  poolStats: {
    maxConcurrency: number;
    workerTabsCreated: number;
    workerTabsReused: number;
    activeTabsClosed: number;
  };
  openTabsAfterRun: number;
  memoryRssMb: number;
  pauseResumeVerified?: boolean;
}

const matrix: ActorMatrixEntry[] = [];
const schedulerBenchmarks: BatchBenchmarkResult[] = [];

async function verifyExportFile(format: ExportFormat, filePath: string): Promise<FormatExportProof> {
  const buf = await readFile(filePath);
  assert.ok(buf.byteLength > 0, `Export ${filePath} is empty`);

  if (format === 'json') {
    const parsed = JSON.parse(buf.toString('utf8')) as unknown;
    assert.ok(Array.isArray(parsed) && parsed.length >= 1, `Invalid JSON export array in ${filePath}`);
  } else if (format === 'jsonl') {
    const lines = buf.toString('utf8').trim().split(/\r?\n/u).filter(Boolean);
    assert.ok(lines.length >= 1, `Empty JSONL in ${filePath}`);
    for (const line of lines) JSON.parse(line);
  } else if (format === 'csv') {
    const lines = buf.toString('utf8').trim().split(/\r?\n/u).filter(Boolean);
    assert.ok(lines.length >= 2, `CSV needs header + >=1 row in ${filePath}`);
  } else if (format === 'tsv') {
    const lines = buf.toString('utf8').trim().split(/\r?\n/u).filter(Boolean);
    assert.ok(lines.length >= 2 && lines[0]!.includes('\t'), `TSV needs tab-delimited header + >=1 row in ${filePath}`);
  } else if (format === 'xlsx') {
    const entries = unzipSync(new Uint8Array(buf));
    assert.ok('xl/workbook.xml' in entries && 'xl/worksheets/sheet1.xml' in entries, `Invalid XLSX zip structure in ${filePath}`);
  } else if (format === 'xml') {
    const text = buf.toString('utf8').trim();
    assert.ok(text.startsWith('<') && text.includes('</'), `Invalid XML in ${filePath}`);
  }

  return {
    bytes: buf.byteLength,
    verified: true,
    file: filePath,
  };
}

async function launchBrowser() {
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
  const { ctx, extensionId } = await launchBrowser();
  context = ctx;

  const studioPage = await context.newPage();
  const pageErrors: string[] = [];
  studioPage.on('pageerror', e => pageErrors.push(e.message));
  await studioPage.addInitScript((url: string) => {
    window.localStorage.setItem('actor-studio:browser-service-url', url);
  }, serviceUrl);

  await studioPage.goto(studioUrl);
  await studioPage.getByText('Backend connected').waitFor({ timeout: 15_000 });

  // Pair via Studio + Extension Popup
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
  const baselineTabCount = context.pages().length;

  // 1. UI Regression Verification:
  //    a) Actor 01 "Run multiple identifiers separately" + Bulk add + JSON mode round trip in Mode B
  await studioPage.getByLabel('Run multiple identifiers separately').check();
  await studioPage.getByRole('button', { name: 'Bulk add', exact: true }).click();
  const bulkDialog = studioPage.getByRole('dialog');
  await bulkDialog.getByLabel('Paste values').fill('controlled-aarav\ncontrolled-priya');
  await bulkDialog.getByRole('button', { name: 'Add values', exact: true }).click();
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 25_000 });
  assert.equal((await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent())?.trim(), '2');
  await studioPage.screenshot({ path: resolve(outDir, 'p3-actor01-multi-separate.png'), fullPage: true });
  await studioPage.getByLabel('Run multiple identifiers separately').uncheck();

  //    b) Switch to JSON mode while Browser Extension active -> must execute via Mode B, NOT Mode A
  await studioPage.locator('#username').fill('controlled-aarav');
  await studioPage.locator('#json-mode').click();
  await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 6_000 });
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 20_000 });
  await studioPage.locator('#form-mode').click();

  // 2. Test ALL 20 Actors individually through Studio UI + Mode B Chrome Extension & Verify ALL 6 Exports (20 x 6 = 120)
  const actorInputs: Record<string, () => Promise<void>> = {
    '01-profile-detail': async () => { await studioPage.locator('#username').fill('controlled-aarav'); },
    '02-company-detail': async () => { await studioPage.locator('#identifier-1').fill('controlled-acme'); },
    '03-profile-search': async () => { await studioPage.locator('#firstname').fill('Aarav'); },
    '04-company-search': async () => { await studioPage.locator('#keyword').fill('controlled'); },
    '05-profile-batch': async () => {
      await studioPage.locator('#usernames-1').fill('controlled-aarav');
      await studioPage.getByRole('button', { name: 'Add URL', exact: true }).click();
      await studioPage.locator('#usernames-2').fill('controlled-priya');
    },
    '06-profile-full-sections': async () => {
      await studioPage.locator('#usernames-1').fill('controlled-aarav');
      await studioPage.getByRole('button', { name: 'Add URL', exact: true }).click();
      await studioPage.locator('#usernames-2').fill('controlled-priya');
    },
    '07-company-employees': async () => { await studioPage.locator('#identifier').fill('controlled-acme'); },
    '08-company-posts-batch': async () => { await studioPage.locator('#company_names-1').fill('controlled-acme'); },
    '09-profile-posts': async () => { await studioPage.locator('#username').fill('controlled-aarav'); },
    '10-mass-profile-posts': async () => { await studioPage.locator('#usernames-1').fill('controlled-aarav'); },
    '11-posts-search': async () => { await studioPage.locator('#keyword').fill('controlled'); },
    '12-company-posts': async () => { await studioPage.locator('#company_name').fill('controlled-acme'); },
    '13-post-detail': async () => { await studioPage.locator('#post_urls-1').fill('900001'); },
    '14-jobs-search': async () => { await studioPage.locator('#keywords').fill('controlled engineer'); },
    '15-job-detail': async () => { await studioPage.locator('#job_id-1').fill('900001'); },
    '16-profile-reactions': async () => { await studioPage.locator('#usernames-1').fill('controlled-aarav'); },
    '17-post-reactions': async () => { await studioPage.locator('#post_urls-1').fill('900001'); },
    '18-profile-comments': async () => { await studioPage.locator('#usernames-1').fill('controlled-priya'); },
    '19-post-engagements': async () => { await studioPage.locator('#postIds-1').fill('900001'); },
    '20-post-reshares': async () => { await studioPage.locator('#post_urls-1').fill('900001'); },
  };

  for (const actorId of definitions.keys()) {
    await studioPage.locator(`[data-actor="${actorId}"]`).click();
    await studioPage.locator('#acq-mode-extension').click();
    await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 8_000 });
    await actorInputs[actorId]!();
    const startMs = performance.now();
    await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
    await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 25_000 });
    const elapsed = Math.round(performance.now() - startMs);
    const countText = (await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent())?.trim() ?? '0';
    const recordCount = Number(countText.replace(/,/gu, ''));
    assert.ok(recordCount >= 1, `Expected >=1 extracted record for ${actorId}, got ${recordCount}`);

    const exportsVerified = {} as Record<ExportFormat, FormatExportProof>;
    for (const fmt of EXPORT_FORMATS) {
      await studioPage.getByLabel('Export format', { exact: true }).selectOption(fmt);
      const pendingDl = studioPage.waitForEvent('download');
      await studioPage.getByRole('button', { name: 'Export', exact: true }).click();
      if (fmt === 'xlsx') {
        const dlExcelBtn = studioPage.getByRole('dialog').getByRole('button', { name: 'Download Excel', exact: true });
        if (await dlExcelBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
          await dlExcelBtn.click();
        }
      }
      const dl = await pendingDl;
      const outFile = resolve(exportsDir, `${actorId}.${fmt}`);
      await dl.saveAs(outFile);
      exportsVerified[fmt] = await verifyExportFile(fmt, outFile);
    }

    matrix.push({
      actorId,
      browserControlledStatus: 'PASSED',
      recordCount,
      durationMs: elapsed,
      sourceLabel: 'Browser Extension Controlled Sandbox',
      exportsVerified,
    });
  }

  // 3. Controlled Bulk Execution Scheduler & Browser Tab Pool Stress Benchmarks (10, 50, 100 targets + Partial Failure)
  async function runBatchBenchmark(opts: {
    name: string;
    identifiers: string[];
    concurrency: number;
    expectedStatus: 'Succeeded' | 'Partial';
    expectedProcessed: number;
    expectedFailed: number;
    testPauseResume?: boolean;
  }): Promise<BatchBenchmarkResult> {
    await studioPage.locator('[data-actor="05-profile-batch"]').click();
    await studioPage.locator('#acq-mode-extension').click();
    await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 8_000 });

    const diagSummary = studioPage.locator('details.options summary', { hasText: 'Extension settings & diagnostics' });
    const isOpen = await studioPage.locator('#browser-max-concurrency').isVisible().catch(() => false);
    if (!isOpen) await diagSummary.click();
    await studioPage.locator('#browser-max-concurrency').selectOption(String(opts.concurrency));

    const clearBtn = studioPage.getByRole('button', { name: 'Clear all', exact: true });
    if (await clearBtn.isEnabled().catch(() => false)) {
      await clearBtn.click();
    }

    await studioPage.getByRole('button', { name: 'Bulk add', exact: true }).click();
    const dlg = studioPage.getByRole('dialog');
    await dlg.getByLabel('Paste values').fill(opts.identifiers.join('\n'));
    await dlg.getByRole('button', { name: 'Add values', exact: true }).click();

    const startMs = performance.now();
    await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();

    let pauseResumeVerified = false;
    if (opts.testPauseResume) {
      const pauseBtn = studioPage.locator('#input-status').getByRole('button', { name: 'Pause', exact: true });
      await pauseBtn.waitFor({ timeout: 15_000 });
      await pauseBtn.click();
      await studioPage.locator('#input-status').getByText(/PAUSED/u).waitFor({ timeout: 10_000 });
      const pairingDuringPause = await (await fetch(`${serviceUrl}/api/pairing`)).json() as { currentJob?: { state: string } };
      assert.equal(pairingDuringPause.currentJob?.state, 'PAUSED');
      await new Promise(r => setTimeout(r, 350));
      const resumeBtn = studioPage.locator('#input-status').getByRole('button', { name: 'Resume', exact: true });
      await resumeBtn.click();
      pauseResumeVerified = true;
    }

    await studioPage.getByText(opts.expectedStatus, { exact: true }).waitFor({ timeout: 160_000 });
    const durationMs = Math.round(performance.now() - startMs);

    const countText = (await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent())?.trim() ?? '0';
    assert.equal(Number(countText.replace(/,/gu, '')), opts.expectedProcessed);

    const pairingAfter = await (await fetch(`${serviceUrl}/api/pairing`)).json() as {
      currentJob?: {
        maxConcurrency?: number;
        batchOutcome?: string;
        rowCount?: number;
        targets?: { state: string }[];
        poolStats?: { maxConcurrency: number; workerTabsCreated: number; workerTabsReused: number; activeTabsClosed: number };
      };
    };
    const job = pairingAfter.currentJob!;
    assert.equal(job.maxConcurrency, opts.concurrency);
    assert.equal(job.targets?.length, opts.identifiers.length);
    assert.ok(job.poolStats, `Missing poolStats on ${opts.name}`);
    assert.ok(job.poolStats.workerTabsCreated >= 1 && job.poolStats.workerTabsCreated <= opts.concurrency);
    assert.equal(job.poolStats.activeTabsClosed, job.poolStats.workerTabsCreated, 'All pooled tabs must close after batch');
    if (opts.expectedFailed === 0 && opts.identifiers.length >= 2) {
      assert.ok(job.poolStats.workerTabsReused >= opts.identifiers.length - opts.concurrency);
    }

    // Wait briefly for OS/Chrome to finalize tab removal events
    await new Promise(r => setTimeout(r, 100));
    const openTabsAfterRun = context!.pages().length;
    assert.equal(openTabsAfterRun, baselineTabCount, `Expected zero leaked worker tabs after ${opts.name}`);

    const benchResult: BatchBenchmarkResult = {
      name: opts.name,
      targetsRequested: opts.identifiers.length,
      concurrencySetting: opts.concurrency,
      durationMs,
      status: opts.expectedStatus,
      totalProcessed: opts.expectedProcessed,
      totalFailed: opts.expectedFailed,
      poolStats: job.poolStats,
      openTabsAfterRun,
      memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      ...(opts.testPauseResume ? { pauseResumeVerified } : {}),
    };
    schedulerBenchmarks.push(benchResult);
    return benchResult;
  }

  const benchIds = (n: number) => Array.from({ length: n }, (_, i) => `controlled-bench-${String(i + 1).padStart(3, '0')}`);

  await runBatchBenchmark({
    name: '10 targets (default sequential worker, concurrency=1)',
    identifiers: benchIds(10),
    concurrency: 1,
    expectedStatus: 'Succeeded',
    expectedProcessed: 10,
    expectedFailed: 0,
  });

  await runBatchBenchmark({
    name: '50 targets (bounded pool, concurrency=3)',
    identifiers: benchIds(50),
    concurrency: 3,
    expectedStatus: 'Succeeded',
    expectedProcessed: 50,
    expectedFailed: 0,
  });

  await runBatchBenchmark({
    name: '100 targets (bounded pool + Pause/Resume, concurrency=3)',
    identifiers: benchIds(100),
    concurrency: 3,
    expectedStatus: 'Succeeded',
    expectedProcessed: 100,
    expectedFailed: 0,
    testPauseResume: true,
  });
  await studioPage.screenshot({ path: resolve(outDir, 'p3-scheduler-100-targets.png'), fullPage: true });

  await runBatchBenchmark({
    name: '10 targets partial failure (8 valid + 2 missing, concurrency=2)',
    identifiers: [...benchIds(8), 'controlled-missing-a', 'controlled-missing-b'],
    concurrency: 2,
    expectedStatus: 'Partial',
    expectedProcessed: 8,
    expectedFailed: 2,
  });

  // Reset concurrency back to default 1
  await studioPage.locator('#browser-max-concurrency').selectOption('1');

  // 4. Visual Field Mapper & Custom Recipe Execution inside real Chrome Tab
  const sessionRes = await fetch(`${serviceUrl}/api/studio/session`, { method: 'POST', headers: { Origin: studioUrl } });
  const { studioToken } = await sessionRes.json() as { studioToken: string };
  const targetSandboxUrl = `${serviceUrl}/controlled/companies/controlled-acme`;
  const vpickRes = await fetch(`${serviceUrl}/api/browser/visual-pick`, {
    method: 'POST',
    headers: { Origin: studioUrl, 'X-Studio-Token': studioToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetUrl: targetSandboxUrl }),
  });
  const { visualPick } = await vpickRes.json() as { visualPick: { id: string } };
  const pickedTab = await context.waitForEvent('page');
  await pickedTab.locator('#actor-studio-visual-mapper-banner').waitFor({ timeout: 10_000 });
  await pickedTab.locator('[data-field="industry"]').click();
  let finalPick: { state: string; result?: { selector: string; textSample: string } } = { state: 'PENDING' };
  for (let i = 0; i < 30; i++) {
    finalPick = (await (await fetch(`${serviceUrl}/api/browser/visual-pick/${visualPick.id}`)).json() as { visualPick: typeof finalPick }).visualPick;
    if (finalPick.state === 'COMPLETED') break;
    await new Promise(r => setTimeout(r, 200));
  }
  assert.equal(finalPick.state, 'COMPLETED');
  assert.ok(finalPick.result?.textSample.includes('Software Infrastructure'));

  // 5. Genuine External Permitted E2E Acquisition (NO addScriptTag — Full Studio -> Mode B -> Extension SW -> Wikidata -> Common Engine -> Export)
  await studioPage.locator('[data-actor="02-company-detail"]').click();
  await studioPage.locator('#acq-mode-extension').click();
  await studioPage.getByText('Extension connected', { exact: true }).waitFor({ timeout: 8_000 });
  const clearCoBtn = studioPage.getByRole('button', { name: 'Clear all', exact: true });
  if (await clearCoBtn.isEnabled().catch(() => false)) {
    await clearCoBtn.click();
  }
  await studioPage.locator('#identifier-1').fill('wikidata:Q2283');
  await studioPage.getByRole('button', { name: 'Run Actor', exact: true }).click();
  await studioPage.getByText('Succeeded', { exact: true }).waitFor({ timeout: 45_000 });
  assert.equal((await studioPage.locator('.stat', { hasText: 'Total records' }).locator('dd').textContent())?.trim(), '1');
  await studioPage.screenshot({ path: resolve(outDir, 'external-wikidata-studio.png'), fullPage: true });

  await studioPage.getByLabel('Export format', { exact: true }).selectOption('json');
  const dlExtJsonP = studioPage.waitForEvent('download');
  await studioPage.getByRole('button', { name: 'Export', exact: true }).click();
  const extJsonPath = resolve(outDir, 'external-wikidata-q2283.json');
  await (await dlExtJsonP).saveAs(extJsonPath);

  await studioPage.getByLabel('Export format', { exact: true }).selectOption('csv');
  const dlExtCsvP = studioPage.waitForEvent('download');
  await studioPage.getByRole('button', { name: 'Export', exact: true }).click();
  const extCsvPath = resolve(outDir, 'external-wikidata-q2283.csv');
  await (await dlExtCsvP).saveAs(extCsvPath);

  const extRows = JSON.parse(await readFile(extJsonPath, 'utf8')) as Record<string, unknown>[];
  assert.equal(extRows.length, 1);
  const extRow = extRows[0]!;
  const extBasic = extRow['basic_info'] as Record<string, unknown> | undefined;
  const extProv = extRow['source_provenance'] as Record<string, unknown> | undefined;
  assert.ok(extBasic && typeof extBasic['name'] === 'string' && extBasic['name'].includes('Microsoft'), 'Expected Microsoft name from Wikidata Q2283');
  assert.equal(extBasic['linkedin_url'], undefined, 'Data Mapping Fix: linkedin_url must NOT be populated with www.wikidata.org URL');
  assert.equal(extProv?.['sourceUrl'], 'https://www.wikidata.org/wiki/Q2283');

  const extJobStatus = await (await fetch(`${serviceUrl}/api/pairing`)).json() as {
    currentJob?: { usageRights?: { policyId: string; export: boolean }; sourceUrl?: string };
  };
  assert.equal(extJobStatus.currentJob?.usageRights?.policyId, 'permitted_external_public_www.wikidata.org');
  assert.equal(extJobStatus.currentJob?.usageRights?.export, true);

  // 6. Run History check after reload
  await studioPage.reload();
  await studioPage.getByRole('button', { name: 'Run History', exact: true }).click();
  await studioPage.getByRole('button', { name: 'Open results', exact: true }).first().waitFor({ timeout: 10_000 });

  assert.deepEqual(pageErrors, []);

  const totalExportFilesVerified = matrix.reduce(
    (sum, entry) => sum + Object.values(entry.exportsVerified).filter(e => e.verified).length,
    0,
  );

  const report = {
    verifiedAt: new Date().toISOString(),
    actorsTestedCount: matrix.length,
    actorsPassedCount: matrix.filter(m => m.browserControlledStatus === 'PASSED').length,
    totalExportFilesVerified,
    expectedExportFiles: 20 * EXPORT_FORMATS.length,
    averageControlledDurationMs: Math.round(matrix.reduce((a, b) => a + b.durationMs, 0) / matrix.length),
    schedulerBenchmarks,
    memoryUsage: process.memoryUsage(),
    visualPickerVerified: true,
    visualPickResult: finalPick.result,
    externalAcquisition: {
      endToEndPath: 'Studio UI (02-company-detail: wikidata:Q2283) -> Mode B -> Extension SW TabPool -> https://www.wikidata.org/wiki/Q2283 -> Common Engine -> Studio Export (NO addScriptTag)',
      url: 'https://www.wikidata.org/wiki/Q2283',
      license: 'CC0 1.0 Public Domain',
      policyId: extJobStatus.currentJob?.usageRights?.policyId,
      extractedName: extBasic['name'],
      linkedinUrlFieldPresent: extBasic['linkedin_url'] !== undefined,
      sourceUrlProvenance: extProv?.['sourceUrl'],
    },
    directLinkedInVerified: '0/20 (Intentionally blocked by policy / access controls)',
    matrix,
  };
  await writeFile(resolve(outDir, 'phase3-report.json'), JSON.stringify(report, null, 2), 'utf8');
  process.stdout.write(
    `Phase 3 verification passed: 20/20 Actors extracted via Studio + Chrome Extension (${totalExportFilesVerified}/120 exports verified), 10/50/100-target Tab Pool benchmarks passed, real Wikidata E2E passed, 0 page errors.\n`,
  );
} finally {
  if (context) await context.close();
  await Promise.all([
    new Promise<void>(r => modeAServer.close(() => r())),
    new Promise<void>(r => modeBServer.close(() => r())),
  ]);
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
}
