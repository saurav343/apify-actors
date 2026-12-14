import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { test, expect } from 'vitest';

test('starts the normal local command and processes a thousand supplied profiles', async () => {
  const portProbe = createServer();
  const listening = once(portProbe, 'listening');
  portProbe.listen(0, '127.0.0.1');
  await listening;
  const { port } = portProbe.address() as AddressInfo;
  await new Promise<void>((resolve, reject) => portProbe.close(error => error ? reject(error) : resolve()));

  const processHandle = spawn(process.execPath, ['packages/backend/src/main.ts'], {
    env: { ...process.env, ACTOR_HOST: '127.0.0.1', ACTOR_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const exited = once(processHandle, 'exit');
  const firstOutput = once(processHandle.stdout, 'data');
  const base = `http://127.0.0.1:${port}`;
  let stderr = '';
  processHandle.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
  try {
    await Promise.race([
      firstOutput,
      exited.then(() => { throw new Error(`The local backend failed to start. ${stderr}`); }),
      delay(6000, null, { ref: false }).then(() => { throw new Error('The local backend startup timed out.'); }),
    ]);
    expect((await fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) })).status).toBe(200);
    const profiles = Array.from({ length: 1000 }, (_, index) => ({
      basic_info: { public_identifier: `native-fixture-${index}` },
    }));
    const response = await fetch(`${base}/api/actors/05-profile-batch/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usernames: profiles.map(profile => profile.basic_info.public_identifier),
        sourceData: { profiles },
      }),
      signal: AbortSignal.timeout(5000),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ rows: [{ totalProcessed: 1000, totalFailed: 0 }] });
  } finally {
    if (processHandle.exitCode === null && processHandle.signalCode === null) processHandle.kill();
    await exited;
  }
}, 12_000);
