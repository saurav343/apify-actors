import { beforeAll, afterAll, expect, test, vi } from 'vitest';
import { executeRuns } from '../src/api.ts';
import type { ActorDetails } from '../src/api.ts';
import { changeInputMode, createDraft, requestsFor } from '../src/workspace.ts';
import type { AddressInfo } from 'node:net';
import { createServer } from '../../packages/backend/src/server.ts';
import { definitions } from '../../packages/backend/src/catalog.ts';
import { richProfileBatchFixture, smokeFixtures } from '../../packages/core/test/fixtures.ts';
import { defaults, formFields, parseObject, planRuns, readValues, uniqueValues, valueErrors } from '../src/input.ts';
import type { Schema } from '../src/input.ts';
import { exportData, fieldsOf, filterRows, projectRows } from '../src/export.ts';
import { strFromU8, unzipSync } from 'fflate';

const server = createServer();

test('Studio defaults to selector-only LinkedIn input and preserves that mode in JSON', () => {
  const definition = definitions.get('15-job-detail')!;
  const actor = { id: definition.id, title: 'Jobs', description: '', inputSchema: definition.inputSchema,
    outputSchema: definition.outputSchema, sourceModes: ['authorized_json'], liveAcquisition: 'BLOCKED' };
  const draft = createDraft(actor);
  draft.values['job_id'] = ['https://www.linkedin.com/jobs/view/12345/'];
  expect.soft(draft.sourceMode).toBe('linkedin');
  expect(requestsFor(actor, draft).requests).toEqual([{ job_id: draft.values['job_id'] }]);
  changeInputMode(draft, 'json', actor.inputSchema);
  expect(requestsFor(actor, draft).requests).toEqual([{ job_id: draft.values['job_id'] }]);
  changeInputMode(draft, 'form', actor.inputSchema);
  expect(draft.sourceMode).toBe('linkedin');
  draft.sourceMode = 'sourceData';
  expect(() => requestsFor(actor, draft)).toThrow(/authorized source/);
});
let base: string;
beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));

test('serves Actor Studio and API health on the same origin', async () => {
  const res = await fetch(base);
  expect(res.status).toBe(200);
  expect(await res.text()).toContain('<title>Actor Studio</title>');
  expect((await fetch(`${base}/health`)).ok).toBe(true);
});

test.each([...definitions.keys()])('%s renders supported form fields and sends accepted payloads', async (id) => {
  const response = await fetch(`${base}/api/actors/${id}`);
  const { inputSchema } = await response.json() as { inputSchema: Parameters<typeof formFields>[0] };
  const fixture = smokeFixtures[Number(id.slice(0, 2))]!;
  const fields = formFields(inputSchema);
  expect(fields.map(field => field.name)).toEqual(Object.keys(inputSchema.properties ?? {}));
  const [body] = planRuns(inputSchema, { ...defaults(inputSchema), ...fixture });
  const run = await fetch(`${base}/api/actors/${id}/run`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  expect(run.status).toBe(200);
  expect(await run.json()).toMatchObject({ actor: id, source: 'authorized_json', rowCount: 1 });
});

test('bulk imports preserve long strings and quoted CSV, with explicit duplicate removal', () => {
  expect(readValues('7000000000000000001\r\nmember-a', 'txt')).toEqual(['7000000000000000001', 'member-a']);
  expect(readValues('URL,Name\r\n"https://www.linkedin.com/in/member-a/","Name, Jr."', 'csv'))
    .toEqual(['https://www.linkedin.com/in/member-a/']);
  expect(() => readValues('["7000000000000000001", 7000000000000000002]', 'json')).toThrow('strings');
  expect(uniqueValues([' same ', '', 'same', 'other'])).toEqual(['same', 'other']);
});

test('Actor 09 accepts a null first-page cursor through Studio and its local API', async () => {
  const actorUrl = `${base}/api/actors/09-profile-posts`;
  const { inputSchema } = await (await fetch(actorUrl)).json() as ActorDetails;
  const fixture = smokeFixtures[9]!;
  const run = (input: Record<string, unknown>) => fetch(`${actorUrl}/run`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  const input = { ...fixture, page_number: 1, pagination_token: null };
  const result = await run(input);
  expect.soft(result.status).toBe(200);
  expect.soft(() => planRuns(inputSchema, input)).not.toThrow();
  expect(planRuns(inputSchema, input)).toEqual([input]);
  expect(await result.json()).toMatchObject({ source: 'authorized_json', rowCount: 1 });
  const continuation = await run({ ...input, page_number: 2 });
  expect(continuation.status).toBe(400);
});

test('rejects unrecognized LinkedIn URL hosts and paths, allows string identifiers, and validates limits', () => {
  const schema = definitions.get('05-profile-batch')!.inputSchema as Parameters<typeof formFields>[0];
  const field = formFields(schema)[0]!;
  const values = ['https://fake.test/in/member/', 'https://www.linkedin.com/jobs/view/123', 'member-a', 'https://www.linkedin.com/in/member-a/'];
  expect(valueErrors(field, values).map(error => error.index)).toEqual([0, 1]);
  expect(() => planRuns(schema, { ...smokeFixtures[5], usernames: Array.from({ length: 1001 }, () => 'member-a') })).toThrow('1000');
  expect(() => planRuns(schema, { ...smokeFixtures[5], usernames: values })).toThrow('LinkedIn');
  expect(() => planRuns(schema, { usernames: ['member-a'] })).toThrow('source');
});

test.each([
  ['08-company-posts-batch', 'company_names', 'https://www.linkedin.com/company/example-fixture-company/', 'second-company'],
  ['10-mass-profile-posts', 'usernames', 'https://www.linkedin.com/in/example-fixture-member/', 'second-member'],
  ['13-post-detail', 'post_urls', 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/', '7000000000000000002'],
  ['15-job-detail', 'job_id', 'https://www.linkedin.com/jobs/view/70000001/', '70000002'],
  ['16-profile-reactions', 'usernames', 'https://www.linkedin.com/in/example-fixture-member/', 'second-member'],
  ['17-post-reactions', 'post_urls', 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/', '7000000000000000002'],
  ['18-profile-comments', 'usernames', 'https://www.linkedin.com/in/example-fixture-member/', 'second-member'],
  ['19-post-engagements', 'postIds', 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/', '7000000000000000002'],
  ['20-post-reshares', 'post_urls', 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/', '7000000000000000002'],
] as const)('%s accepts comma-separated identifiers in Studio when its local handler accepts them', async (id, fieldName, url, alias) => {
  const actorUrl = `${base}/api/actors/${id}`;
  const { inputSchema } = await (await fetch(actorUrl)).json() as ActorDetails;
  const input = { ...smokeFixtures[Number(id.slice(0, 2))], [fieldName]: [`${url}, ${alias}`] };
  const run = await fetch(`${actorUrl}/run`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  expect(run.status).toBe(200);
  expect(await run.json()).toMatchObject({ actor: id, source: 'authorized_json' });
  expect(planRuns(inputSchema, input)).toEqual([input]);
  expect(() => planRuns(inputSchema, { ...input, [fieldName]: [`${url}, `] })).toThrow('empty identifier');
  expect(() => planRuns(inputSchema, { ...input, [fieldName]: [`${url}, https://example.com/`] })).toThrow('LinkedIn');
  const capacity = formFields(inputSchema).find(field => field.name === fieldName)!.schema.maxItems!;
  expect(() => planRuns(inputSchema, { ...input, [fieldName]: [Array(capacity + 1).fill(alias).join(',')] })).toThrow(String(capacity));
});

test('Profile Batch keeps individual input rows for handlers without comma-separated selectors', () => {
  const { inputSchema } = definitions.get('05-profile-batch')!;
  expect(() => planRuns(inputSchema, { ...smokeFixtures[5], usernames: ['example-fixture-member,second-member'] })).toThrow('LinkedIn');
});

test('optional scalar batching creates separate bounded requests and validates sources', () => {
  const schema = definitions.get('01-profile-detail')!.inputSchema as Parameters<typeof formFields>[0];
  const fixture = smokeFixtures[1]!;
  const runs = planRuns(schema, fixture, { field: 'username', values: ['one', 'two'] });
  expect(runs.map(item => item['username'])).toEqual(['one', 'two']);
  expect(() => planRuns(schema, fixture, { field: 'username', values: Array(21).fill('one') })).toThrow('20');
  expect(() => planRuns(schema, { ...fixture, sourceHtml: '<body></body>' })).toThrow('one source');
});

test('projection, filtering and all six exports preserve values and prevent spreadsheet formulas', () => {
  const rows = [{ person: { id: '7000000000000000001' }, text: '=SUM(1,2)', items: [{ name: 'nested' }] }, { text: 'Other' }];
  expect(fieldsOf(rows, true).map(field => field.path.join('.'))).toEqual(['person.id', 'text', 'items']);
  const projected = projectRows(filterRows(rows, 'sum'), [{ path: ['text'], label: 'Title' }, { path: ['person'], label: 'Profile' }]);
  expect(projected).toEqual([{ Title: '=SUM(1,2)', Profile: { id: '7000000000000000001' } }]);
  expect(exportData(projected, 'json').body).toContain('7000000000000000001');
  expect(exportData(projected, 'jsonl').body).toBe(`${JSON.stringify(projected[0])}\n`);
  expect(exportData(projected, 'csv').body).toContain(`"'=SUM(1,2)"`);
  expect(exportData(projected, 'tsv').body).toContain("'=SUM(1,2)\t");
  expect(exportData([{ text: '<&>' }], 'xml').body).toContain('&lt;&amp;&gt;');
  expect(Array.from((exportData(rows, 'xlsx', ['items']).body as Uint8Array).slice(0, 2))).toEqual([80, 75]);
});

test('request and source JSON protect integers outside the safe range', () => {
  expect(() => parseObject('{"jobId": 7000000000000000002}')).toThrow('quotes');
  expect(() => parseObject('{"profiles": [{"id": 7000000000000000002}]}', 'Source JSON')).toThrow('Source JSON');
  expect(parseObject('{"id":"7000000000000000002", "amount": 5.75}')).toEqual({ id: '7000000000000000002', amount: 5.75 });
});

test('selection preserves requested header order even when earlier rows lack a column', () => {
  const rows = [{ two: '2' }, { one: '1' }];
  expect(exportData(rows, 'csv', [], ['one', 'two']).body).toBe('one,two\r\n,2\r\n1,\r\n');
});

test('Excel makes nested record maps individually accessible and marks formula-like inputs as strings', () => {
  const rows = [{ results: { alpha: { name: '=command', id: '7000000000000000001' }, beta: { name: 'B' } } }];
  const parts = unzipSync(exportData(rows, 'xlsx', ['results']).body as Uint8Array);
  const sheet = strFromU8(parts['xl/worksheets/sheet2.xml']!);
  expect(sheet).toContain('Entry key');
  expect(sheet).toContain('Parent row');
  expect(sheet).toContain('alpha');
  expect(sheet).toContain('beta');
  expect(sheet).toContain('7000000000000000001');
  expect(sheet).toContain('=command');
  expect(sheet).not.toContain('<f>');
});

test('Studio surfaces item-level batch failures returned in a successful HTTP response', async () => {
  const baseFetch = globalThis.fetch;
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => baseFetch(new URL(String(input), base), init));
  const actor = { id: '05-profile-batch', title: 'Profile Batch', description: '', sourceModes: ['authorized_json'], liveAcquisition: 'BLOCKED' };
  try {
    const fixture = smokeFixtures[5]!;
    const mixed = await executeRuns(actor, [{ ...fixture, usernames: ['example-fixture-member', 'synthetic-absent'] }]);
    expect(mixed.status).toBe('Partial');
    expect(mixed.logs[0]).toContain('1 failed');
    expect(mixed.rows[0]).toMatchObject({ totalProcessed: 1, totalFailed: 1 });
    const absent = await executeRuns(actor, [{ ...fixture, usernames: ['synthetic-absent'] }]);
    expect(absent.status).toBe('Failed');
  } finally { fetchSpy.mockRestore(); }
});

test('Profile Batch automatically runs rich input over 8 MiB and combines the real API outputs', async () => {
  const definition = definitions.get('05-profile-batch')!;
  const actor: ActorDetails = { id: definition.id, title: 'Profile Batch', description: '', sourceModes: ['authorized_json'],
    liveAcquisition: 'BLOCKED', inputSchema: definition.inputSchema, outputSchema: definition.outputSchema };
  const fixture = richProfileBatchFixture();
  const draft = { ...createDraft(actor), mode: 'json' as const, json: JSON.stringify(fixture) };
  const fetchLocal = globalThis.fetch;
  const posted: number[] = [];
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    posted.push(Buffer.byteLength(String(init?.body)));
    return fetchLocal(new URL(String(input), base), init);
  });
  try {
    const plan = requestsFor(actor, draft);
    const run = await executeRuns(actor, plan.requests, plan.selectorOrder);
    expect(posted.length).toBeGreaterThan(1);
    expect(posted.every(bytes => bytes <= 8 * 1024 * 1024)).toBe(true);
    expect(run.status).toBe('Succeeded');
    expect(run.rows).toHaveLength(1);
    expect(run.rows[0]).toMatchObject({ totalProcessed: 1000, totalFailed: 0 });
    expect(Object.keys(run.rows[0]?.['results'] as object)).toEqual(fixture.usernames);
  } finally { spy.mockRestore(); }
}, 20_000);

test('Byte splitting preserves shared aliases, ambiguous identifiers and global selector order', async () => {
  const actor: ActorDetails = { id: '05-profile-batch', title: 'Profile Batch', description: '', sourceModes: ['authorized_json'],
    liveAcquisition: 'BLOCKED', inputSchema: definitions.get('05-profile-batch')!.inputSchema, outputSchema: {} };
  const about = '東京'.repeat(500_000);
  const profiles = [
    { basic_info: { public_identifier: 'syn-alias', urn: 'urn:li:member:33', about } },
    { basic_info: { public_identifier: 'syn-bridge-a', urn: 'urn:li:member:44', about } },
    { basic_info: { public_identifier: 'syn-third', about } },
    { basic_info: { public_identifier: 'syn-bridge-b', urn: 'urn:li:member:44' } },
  ];
  const usernames = ['syn-alias', 'syn-third', 'urn:li:member:33', 'urn:li:member:44', 'syn-absent', 'https://www.linkedin.com/in/syn-alias/'];
  const plan = requestsFor(actor, { ...createDraft(actor), mode: 'json', json: JSON.stringify({ usernames, sourceData: { profiles } }) });
  expect(plan.requests.length).toBeGreaterThan(1);
  const requestLocal = globalThis.fetch;
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => requestLocal(new URL(String(input), base), init));
  try {
    const run = await executeRuns(actor, plan.requests, plan.selectorOrder);
    const [row] = run.rows;
    expect(run.status).toBe('Partial');
    expect(Object.keys(row?.['results'] as object)).toEqual(['syn-alias', 'syn-third']);
    expect(row).toMatchObject({ totalProcessed: 2, totalFailed: 2, failedUsernames: ['urn:li:member:44', 'syn-absent'],
      failedReasons: { 'urn:li:member:44': 'AMBIGUOUS_IDENTIFIER', 'syn-absent': 'RECORD_NOT_FOUND' },
      duplicateUsernames: { 'urn:li:member:33': 'syn-alias' } });
  } finally { spy.mockRestore(); }
}, 20_000);

test('A failed HTTP chunk keeps completed outputs and marks missing submissions as unresolved', async () => {
  const actor = { id: '05-profile-batch', title: 'Profile Batch', description: '', sourceModes: ['authorized_json'], liveAcquisition: 'BLOCKED' };
  const requestLocal = globalThis.fetch;
  let calls = 0;
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    return ++calls === 1 ? requestLocal(new URL(String(input), base), init) : Promise.reject(new Error('Connection interrupted'));
  });
  try {
    const run = await executeRuns(actor, [smokeFixtures[5]!, { usernames: ['syn-other-request'], sourceData: { profiles: [] } }]);
    expect(run.status).toBe('Partial');
    expect(run.rows[0]).toMatchObject({ totalProcessed: 1, totalFailed: 0, totalUnresolved: 1, unresolvedUsernames: ['syn-other-request'] });
  } finally { spy.mockRestore(); }
});

test('Profile Batch has no output row when every split request fails', async () => {
  const actor = { id: '05-profile-batch', title: 'Profile Batch', description: '', sourceModes: ['authorized_json'], liveAcquisition: 'BLOCKED' };
  const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Connection interrupted'));
  try {
    const requests = [{ usernames: ['offline-first'] }, { usernames: ['offline-second'] }];
    const run = await executeRuns(actor, requests, ['offline-first', 'offline-second']);
    expect(run).toMatchObject({ status: 'Failed', count: 0, rows: [] });
    expect(run.logs.filter(log => log.includes('Connection interrupted'))).toHaveLength(2);
  } finally { spy.mockRestore(); }
});

test('Studio accepts lnkd.in short links for post Actors (13, 17, 19, 20) in Form and JSON modes and /home/ company URLs', () => {
  const short = 'https://lnkd.in/p/dRcQR7DF';
  for (const [id, fieldName] of [['13-post-detail', 'post_urls'], ['17-post-reactions', 'post_urls'],
    ['19-post-engagements', 'postIds'], ['20-post-reshares', 'post_urls']] as const) {
    const def = definitions.get(id)!;
    const actor: ActorDetails = { id, title: id, description: '', sourceModes: ['authorized_json'],
      liveAcquisition: 'BLOCKED', inputSchema: def.inputSchema as Schema, outputSchema: def.outputSchema as Schema };
    const field = formFields(actor.inputSchema).find(item => item.name === fieldName)!;
    expect(valueErrors(field, [short])).toEqual([]);
    const draft = createDraft(actor);
    draft.values[fieldName] = [short];
    expect(requestsFor(actor, draft).requests).toMatchObject([{ [fieldName]: [short] }]);
    changeInputMode(draft, 'json', actor.inputSchema);
    expect(requestsFor(actor, draft).requests).toMatchObject([{ [fieldName]: [short] }]);
    changeInputMode(draft, 'form', actor.inputSchema);
    expect(draft.values[fieldName]).toEqual([short]);
    expect(valueErrors(field, ['http://lnkd.in/p/dRcQR7DF', 'https://lnkd.in/']).map(e => e.index)).toEqual([0, 1]);
  }
  const companyField = formFields(definitions.get('02-company-detail')!.inputSchema as Schema).find(item => item.name === 'identifier')!;
  expect(valueErrors(companyField, ['https://www.linkedin.com/company/codealpha/home/'])).toEqual([]);
  const profileField = formFields(definitions.get('01-profile-detail')!.inputSchema as Schema).find(item => item.name === 'username')!;
  expect(valueErrors(profileField, [short]).length).toBe(1);
});
