import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createBrowserServiceServer } from '../src/server.ts';
import { ExecutionManager } from '../src/execution-manager.ts';
import { PairingError, PairingManager } from '../src/pairing.ts';

const EXT_ID = 'abcdefghijklmnopqrstuvwxyzabcdef';
const EXT_ORIGIN = `chrome-extension://${EXT_ID}`;
const STUDIO_ORIGIN = 'http://127.0.0.1:8787';

describe('browser-service Mode B', () => {
  const servers: ReturnType<typeof createBrowserServiceServer>[] = [];

  afterEach(async () => {
    await Promise.all(servers.map(s => new Promise<void>(resolve => s.close(() => resolve()))));
    servers.length = 0;
  });

  async function startService() {
    const server = createBrowserServiceServer({ studioOrigins: [STUDIO_ORIGIN] });
    servers.push(server);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;
    const sessionRes = await fetch(`${base}/api/studio/session`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN },
    });
    const { studioToken } = await sessionRes.json() as { studioToken: string };
    return { base, studioToken };
  }

  it('rejects unauthorized origins and unauthenticated extension or Studio control calls', async () => {
    const { base } = await startService();
    const badOrigin = await fetch(`${base}/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(badOrigin.status).toBe(403);

    const unauthPoll = await fetch(`${base}/api/extension/poll`, {
      method: 'POST',
      headers: { Origin: EXT_ORIGIN },
    });
    expect(unauthPoll.status).toBe(401);

    const unauthStudioRun = await fetch(`${base}/api/browser/runs`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId: '01-profile-detail', input: { username: 'controlled-aarav' } }),
    });
    expect(unauthStudioRun.status).toBe(401);
  });

  it('resolves normal controlled Actor input, supports Pause/Resume, Acknowledged Transfer, Recipes, and Rights enforcement', async () => {
    const { base, studioToken } = await startService();

    // 1. Studio generates pairing code with X-Studio-Token
    const codeRes = await fetch(`${base}/api/pairing/code`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken },
    });
    expect(codeRes.status).toBe(201);
    const { code } = await codeRes.json() as { code: string };

    const pairRes = await fetch(`${base}/api/pairing/complete`, {
      method: 'POST',
      headers: { Origin: EXT_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, extensionId: EXT_ID, browser: 'Chrome', extensionVersion: '0.1.0' }),
    });
    expect(pairRes.status).toBe(201);
    const { token } = await pairRes.json() as { token: string };

    // 2. Rejects unauthorized live external LinkedIn URL
    const blockedUrlRun = await fetch(`${base}/api/browser/runs`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorId: '01-profile-detail',
        input: { username: 'https://www.linkedin.com/in/example-user/' },
      }),
    });
    expect(blockedUrlRun.status).toBe(403);

    // 3. Controlled sandbox HTML page responds cleanly
    const sandboxRes = await fetch(`${base}/controlled/profiles/controlled-aarav`);
    expect(sandboxRes.status).toBe(200);
    expect(await sandboxRes.text()).toContain('Aarav Mehta');

    // 4. Create reusable extraction recipe
    const rcpRes = await fetch(`${base}/api/browser/recipes`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Controlled Profile Card',
        hostPattern: '127.0.0.1',
        actorIds: ['01-profile-detail'],
        mode: 'single',
        fields: [{ fieldPath: 'fullname', selector: 'h1[data-field="fullname"]' }],
      }),
    });
    expect(rcpRes.status).toBe(201);

    // 5. Normal Actor input ("controlled-aarav") resolves automatically to sandbox target
    const enqueueRes = await fetch(`${base}/api/browser/runs`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorId: '01-profile-detail',
        input: { username: 'controlled-aarav', includeEmail: false },
      }),
    });
    expect(enqueueRes.status).toBe(202);
    const { job: created } = await enqueueRes.json() as { job: { id: string; targetUrl: string; requiredOrigin: string } };
    expect(created.targetUrl).toBe(`${base}/controlled/profiles/controlled-aarav`);

    // 6. Extension polls -> Pause -> Resume -> Acknowledged chunked transfer
    const pollRes = await fetch(`${base}/api/extension/poll`, {
      method: 'POST',
      headers: { Origin: EXT_ORIGIN, Authorization: `Bearer ${token}` },
    });
    const { job: polled, recipes: extRecipes } = await pollRes.json() as { job: { id: string }; recipes: unknown[] };
    expect(polled.id).toBe(created.id);
    expect(extRecipes).toHaveLength(1);

    await fetch(`${base}/api/browser/runs/${created.id}/pause`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken },
    });
    const pausedView = await (await fetch(`${base}/api/browser/runs/${created.id}`)).json() as { job: { state: string } };
    expect(pausedView.job.state).toBe('PAUSED');

    await fetch(`${base}/api/browser/runs/${created.id}/resume`, {
      method: 'POST',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken },
    });

    const transferRes = await fetch(`${base}/api/extension/jobs/${created.id}/transfer`, {
      method: 'POST',
      headers: { Origin: EXT_ORIGIN, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transferSeq: 1,
        partialSourceData: {
          profiles: [{
            username: 'controlled-aarav',
            public_identifier: 'controlled-aarav',
            fullname: 'Aarav Mehta (Controlled Sandbox)',
            headline: 'Staff Data Platform Engineer',
          }],
        },
        finalize: true,
        sourceType: 'controlled_local_page',
        provenance: {
          sourceLabel: 'Controlled Sandbox Profile Fixture',
          sourceUrl: created.targetUrl,
          capturedAt: new Date().toISOString(),
        },
      }),
    });
    expect(transferRes.status).toBe(200);
    const { acked, job: completed } = await transferRes.json() as { acked: boolean; job: { state: string; rowCount: number } };
    expect(acked).toBe(true);
    expect(completed.state).toBe('COMPLETED');
    expect(completed.rowCount).toBe(1);

    const exportJson = await fetch(`${base}/api/browser/runs/${created.id}/export?format=json`, {
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken },
    });
    expect(exportJson.status).toBe(200);
    const exportCsv = await fetch(`${base}/api/browser/runs/${created.id}/export?format=csv`, {
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken },
    });
    expect(exportCsv.status).toBe(200);

    // 7. Revoke session and verify old token stops working
    const revokeRes = await fetch(`${base}/api/pairing`, {
      method: 'DELETE',
      headers: { Origin: STUDIO_ORIGIN, 'X-Studio-Token': studioToken },
    });
    expect(revokeRes.status).toBe(200);
    const afterRevoke = await fetch(`${base}/api/extension/poll`, {
      method: 'POST',
      headers: { Origin: EXT_ORIGIN, Authorization: `Bearer ${token}` },
    });
    expect(afterRevoke.status).toBe(401);
  });

  it('expires pairing codes cleanly, retains connection across 30s MV3 alarm cycle, and fails active jobs when revoked', () => {
    let now = 1_000_000;
    const pairing = new PairingManager({ codeTtlMs: 5_000, now: () => now });
    const exec = new ExecutionManager();
    const { code } = pairing.createPairingCode();
    now += 6_000;
    expect(() => pairing.completePairing({ code, extensionId: EXT_ID })).toThrow(PairingError);

    const fresh = pairing.createPairingCode();
    pairing.completePairing({ code: fresh.code, extensionId: EXT_ID });
    // After 40s (exceeding the 30s Chrome MV3 alarm cycle), connection must still be active under default 75s TTL
    now += 40_000;
    expect(pairing.status().connected).toBe(true);
    now += 40_000;
    expect(pairing.status().connected).toBe(false);

    const job = exec.enqueueJob({
      actorId: '01-profile-detail',
      input: { username: 'controlled-aarav' },
      executionMode: 'synthetic_contract_smoke',
      serviceBaseUrl: 'http://127.0.0.1:8788',
      paired: true,
    });
    pairing.revoke();
    const failedCount = exec.failActiveJobsOnRevocation();
    expect(failedCount).toBe(1);
    expect(exec.getJob(job.id)?.state).toBe('FAILED');
    expect(exec.getJob(job.id)?.error?.code).toBe('SESSION_REVOKED');
  });

  it('computes honest Actor 05 batch outcome (FAILED when 0 processed, PARTIAL when mixed, SUCCEEDED when all processed)', () => {
    const exec = new ExecutionManager({ approvedLocalTestHosts: ['127.0.0.1'] });
    const startBatch = (usernames: string[]) => {
      exec.enqueueJob({
        actorId: '05-profile-batch',
        input: { usernames },
        serviceBaseUrl: 'http://127.0.0.1:8788',
        paired: true,
      });
      return exec.claimNextQueuedJob()!;
    };

    // Case 1: All failed (0 processed, 2 failed)
    const jFail = startBatch(['controlled-aarav', 'controlled-priya']);
    const failDone = exec.completeJobWithResult(jFail.id, {
      sourceType: 'controlled_local_page',
      provenance: { sourceLabel: 'Test', sourceUrl: 'http://127.0.0.1:8788/controlled/profiles/x', capturedAt: new Date().toISOString() },
      payload: { sourceData: { profiles: [] } },
    });
    expect(failDone.state).toBe('FAILED');
    expect(failDone.batchOutcome).toBe('FAILED');
    expect(failDone.rowCount).toBe(0);
    expect(failDone.error?.code).toBe('ALL_ITEMS_FAILED');

    // Case 2: Mixed partial (1 processed, 1 failed)
    const jPart = startBatch(['controlled-aarav', 'controlled-priya']);
    const partDone = exec.completeJobWithResult(jPart.id, {
      sourceType: 'controlled_local_page',
      provenance: { sourceLabel: 'Test', sourceUrl: 'http://127.0.0.1:8788/controlled/profiles/controlled-aarav', capturedAt: new Date().toISOString() },
      payload: { sourceData: { profiles: [{ username: 'controlled-aarav', public_identifier: 'controlled-aarav', fullname: 'Aarav' }] } },
    });
    expect(partDone.state).toBe('COMPLETED');
    expect(partDone.batchOutcome).toBe('PARTIAL');
    expect(partDone.rowCount).toBe(1);

    // Case 3: All succeeded (2 processed, 0 failed)
    const jOk = startBatch(['controlled-aarav', 'controlled-priya']);
    const okDone = exec.completeJobWithResult(jOk.id, {
      sourceType: 'controlled_local_page',
      provenance: { sourceLabel: 'Test', sourceUrl: 'http://127.0.0.1:8788/controlled/profiles/controlled-priya', capturedAt: new Date().toISOString() },
      payload: {
        sourceData: {
          profiles: [
            { username: 'controlled-aarav', public_identifier: 'controlled-aarav', fullname: 'Aarav' },
            { username: 'controlled-priya', public_identifier: 'controlled-priya', fullname: 'Priya' },
          ],
        },
      },
    });
    expect(okDone.state).toBe('COMPLETED');
    expect(okDone.batchOutcome).toBe('SUCCEEDED');
    expect(okDone.rowCount).toBe(2);
  });

  it('tracks bounded concurrency, per-target execution states, TabPoolStats, cancellation, and wikidata QID resolution', () => {
    const exec = new ExecutionManager({ approvedLocalTestHosts: ['127.0.0.1'] });

    // Default maxConcurrency = 1, 10 bench profiles -> 10 PENDING targets
    const benchNames = Array.from({ length: 10 }, (_, i) => `controlled-bench-${String(i + 1).padStart(3, '0')}`);
    const defaultJob = exec.enqueueJob({
      actorId: '05-profile-batch',
      input: { usernames: benchNames },
      serviceBaseUrl: 'http://127.0.0.1:8788',
      paired: true,
    });
    expect(defaultJob.maxConcurrency).toBe(1);
    expect(defaultJob.targets?.length).toBe(10);
    expect(defaultJob.targets?.every(t => t.state === 'PENDING')).toBe(true);

    // Bounded maxConcurrency (clamped at 4)
    const boundedJob = exec.enqueueJob({
      actorId: '05-profile-batch',
      input: { usernames: ['controlled-bench-001', 'controlled-bench-002'] },
      maxConcurrency: 99,
      serviceBaseUrl: 'http://127.0.0.1:8788',
      paired: true,
    });
    expect(boundedJob.maxConcurrency).toBe(4);
    const claimed = exec.claimNextQueuedJob();
    // Claim first queued (defaultJob)
    expect(claimed?.id).toBe(defaultJob.id);

    exec.updateJobStatus(defaultJob.id, {
      state: 'RUNNING',
      targetUpdates: [{ index: 0, targetUrl: defaultJob.targets![0]!.targetUrl, state: 'RUNNING', workerTabId: 77 }],
      poolStats: { maxConcurrency: 1, workerTabsCreated: 1, workerTabsReused: 0, activeTabsClosed: 0 },
    });
    expect(exec.getJob(defaultJob.id)?.targets?.[0]?.state).toBe('RUNNING');
    expect(exec.getJob(defaultJob.id)?.targets?.[0]?.workerTabId).toBe(77);

    exec.cancelJob(defaultJob.id);
    expect(exec.getJob(defaultJob.id)?.state).toBe('CANCELLED');
    expect(exec.getJob(defaultJob.id)?.targets?.[0]?.state).toBe('CANCELLED');
    expect(exec.getJob(defaultJob.id)?.targets?.[9]?.state).toBe('CANCELLED');

    // Wikidata Q2283 resolution for 02-company-detail
    const wdJob = exec.enqueueJob({
      actorId: '02-company-detail',
      input: { identifier: ['wikidata:Q2283'] },
      serviceBaseUrl: 'http://127.0.0.1:8788',
      paired: true,
    });
    expect(wdJob.targetUrl).toBe('https://www.wikidata.org/wiki/Q2283');
    expect(wdJob.requiredOrigin).toBe('https://www.wikidata.org/*');
    expect(wdJob.sourceType).toBe('permitted_external_public_page');
  });
});
