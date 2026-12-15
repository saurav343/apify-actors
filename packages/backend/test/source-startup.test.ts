import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { createServer as createPortProbe } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from 'vitest';
import { createServer } from '../src/server.ts';

test('the normal backend entry loads the optional contact and portfolio URLs from the persistent startup file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'actor-studio-source-'));
  const probe = createPortProbe().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = (probe.address() as AddressInfo).port;
  await new Promise<void>((done, fail) => probe.close(error => error ? fail(error) : done()));
  await writeFile(join(directory, '.env.local'),
    'ACTOR_WIKIDATA_CONTACT=https://example.test/contact\n'
    + 'ACTOR_PORTFOLIO_PROFILE_URLS=https://www.linkedin.com/in/controlled-example-1/, https://www.linkedin.com/in/controlled-example-2/\n');
  const env = { ...process.env, ACTOR_PORT: String(port), ACTOR_HOST: '127.0.0.1' } as NodeJS.ProcessEnv;
  delete env['ACTOR_WIKIDATA_CONTACT'];
  delete env['ACTOR_PORTFOLIO_PROFILE_URLS'];
  const child = spawn(process.execPath, ['--env-file-if-exists=.env.local', resolve('packages/backend/src/main.ts')],
    { cwd: directory, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const exit = once(child, 'exit');
  try {
    await Promise.race([once(child.stdout, 'data'), exit.then(() => { throw new Error('Backend exited before listening.'); }),
      delay(6000, null, { ref: false }).then(() => { throw new Error('Backend did not start.'); })]);
    const { actors } = await (await fetch(`http://127.0.0.1:${port}/api/actors`)).json();
    expect(actors.filter((actor: { sourceModes: string[] }) => actor.sourceModes.includes('wikidata_company')).map((actor: { id: string }) => actor.id))
      .toEqual(['02-company-detail', '04-company-search']);
    expect(actors.filter((actor: { sourceModes: string[] }) => actor.sourceModes.includes('owner_portfolio_profile')).map((actor: { id: string }) => actor.id))
      .toEqual(['01-profile-detail', '05-profile-batch', '06-profile-full-sections']);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exit;
    await rm(join(directory, '.env.local'), { force: true });
    await rmdir(directory);
  }
}, 10_000);

test('missing alternative configuration is reported without changing the direct LinkedIn reason', async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/actors/04-company-search`;
    const detail = await (await fetch(url)).json();
    expect(detail).toMatchObject({ liveAcquisition: 'BLOCKED', unconfiguredSources: ['wikidata_company'] });
    const response = await fetch(`${url}/run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keyword: 'GOOGLE' }) });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: { code: 'LIVE_SOURCE_BLOCKED', stage: 'source_selection',
      reason: 'ADAPTER_NOT_IMPLEMENTED', unconfiguredSources: ['wikidata_company'], message: expect.stringContaining('operator contact') } });
  } finally { await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done())); }
});
