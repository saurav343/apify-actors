import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { expectedField, smokeFixtures } from '../packages/core/test/fixtures.ts';
import { currentArtifact, loadManifest, saveManifest, workspace } from './portfolio.ts';
import type { ReleaseActor } from './portfolio.ts';

const execute = promisify(execFile);
const manifest = loadManifest();
const evidence = resolve(workspace, 'test-results');
await mkdir(evidence, { recursive: true });
const runPath = await mkdtemp(resolve(evidence, 'standalone-'));
const offlineEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ACTOR_|APIFY_|CRAWLEE_)/i.test(key)));

async function checkBundle(actor: ReleaseActor) {
  const directory = resolve(runPath, actor.actorName);
  const store = resolve(directory, 'key_value_stores', 'default');
  const record = { number: actor.number, actor: actor.actorName, artifact: actor.artifactPath };
  await mkdir(store, { recursive: true });
  await writeFile(resolve(store, 'INPUT.json'), JSON.stringify(smokeFixtures[actor.number]));
  try {
    const artifact = currentArtifact(actor);
    const { stdout, stderr } = await execute(process.execPath, [resolve(artifact, 'main.mjs')], {
      cwd: artifact,
      env: { ...offlineEnv, CRAWLEE_STORAGE_DIR: directory },
      maxBuffer: 512 * 1024,
      timeout: 25_000,
      windowsHide: true,
    });
    await writeFile(resolve(directory, 'run.log'), stdout + stderr);
    const summary = JSON.parse(await readFile(resolve(store, 'RUN_SUMMARY'), 'utf8')) as Record<string, unknown>;
    assert.equal(summary.status, 'SUCCEEDED');
    assert.equal(summary.source, 'authorized_json');
    assert.equal(summary.items, 1);
    const dataset = resolve(directory, 'datasets', 'default');
    const items = (await readdir(dataset)).filter(name => /^\d+\.json$/.test(name));
    assert.equal(items.length, 1);
    const row = JSON.parse(await readFile(resolve(dataset, items[0]!), 'utf8')) as object;
    assert.ok(Object.hasOwn(row, expectedField[actor.number]!), 'Missing expected output field');
    actor.standaloneStatus = 'SYNTHETIC_TEST_PASSED';
    return { ...record, status: 'PASSED', items: items.length };
  } catch (error: unknown) {
    actor.standaloneStatus = 'FAILED';
    const message = String(error);
    await writeFile(resolve(directory, 'failure.log'), message);
    return { ...record, status: 'FAILED', error: message };
  }
}

const checks: Awaited<ReturnType<typeof checkBundle>>[] = [];
const pending = manifest.actors.values();
await Promise.all(Array.from({ length: 3 }, async () => {
  for (const actor of pending) checks.push(await checkBundle(actor));
}));
checks.sort((left, right) => left.number - right.number);
const report = {
  transport: 'local storage',
  resultType: 'synthetic_local_integration',
  evidencePath: relative(workspace, runPath).replaceAll('\\', '/'),
  checks,
};
await writeFile(resolve(evidence, 'standalone-summary.json'), `${JSON.stringify(report, null, 2)}\n`);
saveManifest(manifest);
const passed = checks.filter(check => check.status === 'PASSED').length;
console.log(`Standalone local runtime passed for ${passed}/${checks.length} Actors.`);
if (passed !== manifest.actors.length) process.exitCode = 1;
