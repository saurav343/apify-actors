import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { smokeFixtures } from '../packages/core/test/fixtures.ts';
import { currentArtifact, loadManifest, saveManifest, workspace } from './portfolio.ts';
import type { ReleaseActor } from './portfolio.ts';

const out = resolve(workspace, 'test-results');
mkdirSync(out, { recursive: true });
const manifest = loadManifest();
const compile = spawnSync(process.execPath, [resolve(workspace, 'node_modules/typescript/bin/tsc'), '--noEmit'], {
  cwd: workspace, stdio: 'inherit', timeout: 120_000,
});
if (compile.status !== 0) throw new Error('Workspace typecheck failed.');

const vitestOutput = resolve(out, 'vitest.json');
const tested = spawnSync(process.execPath, [
  resolve(workspace, 'node_modules/vitest/vitest.mjs'), 'run', '--reporter=json', '--outputFile', vitestOutput,
], { cwd: workspace, stdio: 'inherit', timeout: 180_000 });
if (tested.status !== 0) throw new Error('Workspace tests failed.');
const result = JSON.parse(readFileSync(vitestOutput, 'utf8')) as {
  testResults: { assertionResults: { ancestorTitles: string[]; title: string; status: string }[] }[];
};
const assertions = result.testResults.flatMap(suite => suite.assertionResults);
for (const actor of manifest.actors) {
  const name = actor.implementationPath.split('/').at(-1);
  const checks = assertions.filter(test => test.ancestorTitles[0] === name);
  if (checks.length !== 2 || checks.some(check => check.status !== 'passed')) {
    throw new Error(`Expected both integration tests to pass for ${name}.`);
  }
  const apiCheck = assertions.find(test => test.title ===
    `${name} processes its own supplied records through the shared local API`);
  if (apiCheck?.status !== 'passed') throw new Error(`Expected local API integration to pass for ${name}.`);
  actor.unitTestStatus = 'SYNTHETIC_TEST_PASSED';
  actor.localApiStatus = 'SYNTHETIC_TEST_PASSED';
  actor.sourceStatus = 'SYNTHETIC_TEST_PASSED';
  actor.inputContractStatus = 'SYNTHETIC_TEST_PASSED';
}
manifest.deliveryMode = 'local';
saveManifest(manifest);
console.log(`Passed typecheck and ${assertions.length} tests, including core and local API checks for all 20 Actors.`);

if (process.argv.includes('--docker')) {
  const execute = promisify(execFile);
  const artifacts = manifest.actors.map(actor => [actor, currentArtifact(actor)] as const);
  const remaining = [...artifacts];
  const smokeScript = [
    'export CRAWLEE_STORAGE_DIR=/tmp/scoped-actor-storage',
    'mkdir -p "$CRAWLEE_STORAGE_DIR/key_value_stores/default"',
    'printf "%s" "$SMOKE_INPUT" > "$CRAWLEE_STORAGE_DIR/key_value_stores/default/INPUT.json"',
    'unset SMOKE_INPUT',
    'node main.mjs',
    'cat "$CRAWLEE_STORAGE_DIR/key_value_stores/default/RUN_SUMMARY"',
  ].join('\n');

  async function verifyDocker(actor: ReleaseActor, artifact: string): Promise<void> {
    const tag = `linkedin-actors/${actor.actorName}:local`;
    const file = resolve(out, `docker-${actor.number}.log`);
    let logs = '';
    try {
      const build = await execute('docker', ['build', '--pull=false', '-t', tag, artifact], {
        cwd: workspace, timeout: 240_000, maxBuffer: 2 * 1024 * 1024,
      });
      actor.dockerBuildStatus = 'PASSED';
      actor.localImage = tag;
      logs += build.stdout + build.stderr;
      const smoke = await execute('docker', [
        'run', '--rm', '--network', 'none', '--env', `SMOKE_INPUT=${JSON.stringify(smokeFixtures[actor.number])}`,
        tag, 'sh', '-ceu', smokeScript,
      ], { cwd: workspace, timeout: 60_000, maxBuffer: 1024 * 1024 });
      logs += '\n' + smoke.stdout + smoke.stderr;
      const summaryStart = smoke.stdout.lastIndexOf('\n{');
      if (summaryStart < 0) throw new Error('Missing Docker run summary.');
      const summary = JSON.parse(smoke.stdout.slice(summaryStart)) as { status?: string; source?: string; items?: number };
      if (summary.status !== 'SUCCEEDED' || summary.source !== 'authorized_json' || summary.items !== 1) {
        throw new Error('Unexpected Docker smoke result.');
      }
      actor.dockerSmokeStatus = 'PASSED';
      console.log(`Docker build and offline smoke passed for ${actor.actorName}.`);
    } catch (error) {
      if (actor.dockerBuildStatus !== 'PASSED') actor.dockerBuildStatus = 'FAILED';
      else actor.dockerSmokeStatus = 'FAILED';
      logs += '\n' + String(error);
      console.error(`Docker verification failed for ${actor.actorName}. See ${file}.`);
    } finally {
      writeFileSync(file, logs, 'utf8');
    }
  }

  async function worker(): Promise<void> {
    for (let next = remaining.shift(); next !== undefined; next = remaining.shift()) {
      await verifyDocker(...next);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  saveManifest(manifest);
  const passed = manifest.actors.filter(actor => actor.dockerSmokeStatus === 'PASSED').length;
  console.log(`Docker offline smoke results: ${passed}/${manifest.actors.length}.`);
  if (passed !== manifest.actors.length) process.exitCode = 1;
}
