import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { exportData } from '../Frontend/src/export.ts';
import type { Format } from '../Frontend/src/export.ts';
import type { RecordValue, Schema } from '../Frontend/src/input.ts';
import { planRuns } from '../Frontend/src/input.ts';
import { definitions } from '../packages/backend/src/catalog.ts';
import { createServer } from '../packages/backend/src/server.ts';
import { expectedField, richProfileBatchFixture, smokeFixtures } from '../packages/core/test/fixtures.ts';
import { deepContractInputs } from '../packages/core/test/deep-contract-fixtures.ts';

const output = resolve(process.argv[2] ?? 'test-results/p0-portfolio');
const useRichFixtures = process.argv.includes('--rich-fixtures');
const formats = ['json', 'jsonl', 'csv', 'tsv', 'xlsx', 'xml'] as const satisfies readonly Format[];
const server = createServer();
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

function submit(actor: string, input: string): Promise<Response> {
  return fetch(`${base}/api/actors/${actor}/run`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: input,
    signal: AbortSignal.timeout(15_000),
  });
}

function checkAnnouncedSize(actor: string, bytes: number): Promise<{ status: number | undefined; body: string }> {
  return new Promise((resolve, reject) => {
    const pending = request(`${base}/api/actors/${actor}/run`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': bytes },
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => { body += chunk; });
      response.once('error', reject);
      response.once('end', () => resolve({ status: response.statusCode, body }));
    });
    pending.once('error', reject);
    pending.setTimeout(5000, () => pending.destroy(new Error('Timed out checking the advertised request length.')));
    // The server checks Content-Length before consuming a body.
    pending.flushHeaders();
  });
}

try {
  const catalog = await fetch(`${base}/api/actors`);
  assert.equal(catalog.status, 200);
  const { actors } = await catalog.json() as { actors: { id: string }[] };
  assert.equal(actors.length, 20);
  const index = [];
  for (const { id } of actors) {
    assert.match(id, /^\d{2}-[a-z0-9-]+$/);
    const number = Number(id.slice(0, 2));
    const rich = useRichFixtures && deepContractInputs[number];
    const response = await submit(id, JSON.stringify(rich || smokeFixtures[number]));
    assert.equal(response.status, 200, `${id} should process its synthetic fixture`);
    const result = await response.json() as { actor: string; source: string; rowCount: number; rows: RecordValue[] };
    assert.equal(result.actor, id);
    assert.equal(result.source, 'authorized_json');
    assert.equal(result.rowCount, rich && number === 19 ? 2 : 1);
    assert.equal(result.rows.length, result.rowCount);
    assert.ok(Object.hasOwn(result.rows[0]!, expectedField[number]!));
    const folder = resolve(output, id);
    await mkdir(folder, { recursive: true });
    await writeFile(resolve(folder, 'response.json'), JSON.stringify(result, null, 2));
    for (const format of formats) {
      await writeFile(resolve(folder, `results.${format}`), exportData(result.rows, format).body);
    }
    index.push({ id, rowCount: result.rowCount, formats, fixture: rich ? 'rich_contract' : 'smoke' });
  }
  await writeFile(resolve(output, 'index.json'), JSON.stringify({ fixtureType: 'synthetic', actors: index }, null, 2));

  const batchId = '05-profile-batch';
  const oversized = richProfileBatchFixture();
  const { profiles } = oversized.sourceData;
  const inputFor = (records: typeof profiles) => ({
    usernames: records.map(record => record.basic_info.public_identifier), sourceData: { profiles: records },
  });
  const wire = JSON.stringify(oversized);
  const schema = definitions.get(batchId)!.inputSchema as Schema;
  assert.throws(() => planRuns(schema, oversized), /8 MiB/);
  const rejected = await checkAnnouncedSize(batchId, Buffer.byteLength(wire));
  assert.equal(rejected.status, 413);
  const refusal = JSON.parse(rejected.body) as { error: { code: string } };
  assert.equal(refusal.error.code, 'REQUEST_TOO_LARGE');
  const batches = [profiles.slice(0, 500), profiles.slice(500)];
  const split = [];
  const matched = new Set<string>();
  for (const records of batches) {
    const input = inputFor(records);
    const [payload] = planRuns(schema, input);
    const chunk = JSON.stringify(payload);
    const response = await submit(batchId, chunk);
    assert.equal(response.status, 200);
    const { rows: [result] } = await response.json() as { rows: [{ totalProcessed: number; totalFailed: number; results: RecordValue }] };
    assert.equal(result.totalProcessed, records.length);
    assert.equal(result.totalFailed, 0);
    const keys = Object.keys(result.results);
    assert.deepEqual(keys, input.usernames);
    for (const key of keys) matched.add(key);
    split.push({ bytes: Buffer.byteLength(chunk), processed: result.totalProcessed, failed: result.totalFailed });
  }
  assert.equal(matched.size, profiles.length);
  await writeFile(resolve(output, 'batch-boundary.json'), JSON.stringify({
    actor: batchId, fixtureType: 'synthetic', configuredLimitBytes: 8 * 1024 * 1024,
    oversized: { bytes: Buffer.byteLength(wire), selectors: profiles.length, rejectedByStudio: true, httpStatus: rejected.status, code: refusal.error.code },
    split, uniqueMatches: matched.size,
  }, null, 2));
  console.log(`Generated ${formats.length * index.length} files from actual local API results; split Actor 05 batch retained ${matched.size} matches.`);
} finally {
  await new Promise<void>(resolve => server.close(() => resolve()));
}
