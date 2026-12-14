import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createServer } from '../packages/backend/src/server.ts';
import type { Row } from '../packages/core/src/index.ts';

const fixtureRegistry = 'audit/fixtures/registry.json';
const registry = JSON.parse(await readFile(fixtureRegistry, 'utf8')) as {
  tracks: { authorized_real: { profileIdentifiers: { index: number; url: string; authorizationStatus: string }[] } };
};
const profile = registry.tracks.authorized_real.profileIdentifiers.find(fixture => fixture.authorizationStatus === 'AUTHORIZED_CONTROLLED_BENCHMARK');
assert(profile);
const company = 'https://www.linkedin.com/company/synthetic-actor-test/';
const post = 'https://www.linkedin.com/feed/update/urn:li:activity:8900000000000000099/';
const job = 'https://www.linkedin.com/jobs/view/89000001/';
const inputs: Record<string, Row> = {
  '01-profile-detail': { username: profile.url, includeEmail: false },
  '02-company-detail': { identifier: [company] },
  '03-profile-search': { firstname: 'Synthetic', lastname: 'Scope', include_email: false },
  '04-company-search': { keyword: 'Synthetic Actor Scope' },
  '05-profile-batch': { usernames: [profile.url], includeEmail: false },
  '06-profile-full-sections': { usernames: [profile.url], includeEmail: false },
  '07-company-employees': { identifier: company },
  '08-company-posts-batch': { company_names: [company] },
  '09-profile-posts': { username: profile.url },
  '10-mass-profile-posts': { usernames: [profile.url] },
  '11-posts-search': { keyword: 'Synthetic authorized post' },
  '12-company-posts': { company_name: company },
  '13-post-detail': { post_urls: [post] },
  '14-jobs-search': { keywords: 'Synthetic Engineer', location: 'New York' },
  '15-job-detail': { job_id: [job] },
  '16-profile-reactions': { usernames: [profile.url] },
  '17-post-reactions': { post_urls: [post] },
  '18-profile-comments': { usernames: [profile.url] },
  '19-post-engagements': { postIds: [post] },
  '20-post-reshares': { post_urls: [post] },
};

const server = createServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
try {
  const catalog = await (await fetch(`${base}/api/actors`)).json() as { actors: {
    id: string; sourceModes: string[]; liveAcquisition: string; linkedinCapability: string;
  }[] };
  assert.equal(catalog.actors.length, 20);
  const checks = [];
  for (const actor of catalog.actors) {
    assert(actor.linkedinCapability);
    assert.equal(actor.liveAcquisition, 'BLOCKED');
    assert(!actor.sourceModes.includes('nyc_open_data'));
    const input = inputs[actor.id];
    assert(input, `Missing selector case for ${actor.id}`);
    const controlled = JSON.stringify(input).includes(profile.url);
    const response = await fetch(`${base}/api/actors/${actor.id}/run`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
    });
    const result = await response.json() as { error?: { code: string }; rows?: unknown[] };
    assert.equal(response.status, 422, actor.id);
    assert.equal(result.error?.code, 'LIVE_SOURCE_BLOCKED', actor.id);
    assert.equal(result.rows, undefined, actor.id);
    checks.push({ actor: actor.id, capability: actor.linkedinCapability, inputFields: Object.keys(input),
      fixture: controlled ? `Controlled profile ${profile.index} in ${fixtureRegistry}` : 'synthetic selector only',
      status: response.status, error: result.error.code, liveStatus: 'BLOCKED' });
  }
  const nyc = await fetch(`${base}/api/actors/15-job-detail/run`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ job_id: ['123456'], sourceProvider: 'nyc_open_data' }),
  });
  assert.equal(nyc.status, 400);
  const evidence = resolve('test-results/linkedin-scope');
  await mkdir(evidence, { recursive: true });
  await writeFile(resolve(evidence, 'source-gate.json'), `${JSON.stringify({
    scope: 'Local HTTP gate test. No upstream service is configured for these requests.',
    defaultNycExperiment: { status: nyc.status, advertised: false }, checks,
  }, null, 2)}\n`);
  console.log(`Checked ${checks.length} Actor-specific selector requests. All returned LIVE_SOURCE_BLOCKED.`);
} finally {
  await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
}
