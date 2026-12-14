import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { definitions } from '../packages/backend/src/catalog.ts';
import { execute, isRow } from '../packages/core/src/index.ts';
import { batchCursorInput, deepContractInputs, profile } from '../packages/core/test/deep-contract-fixtures.ts';
import { workspace } from './portfolio.ts';

interface ActorReference {
  number: number;
  id: string;
  outputContract: {
    primaryExampleFieldTypes: Record<string, string[]>;
    pathsOnlyInExample: string[];
    sharedPathsWithDifferentSampleTypes: { path: string }[];
  };
}

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
}

function valueAt(rows: unknown[], path: string): unknown[] {
  return path.match(/[^.[\]]+|\[\]/g)!.reduce<unknown[]>((values, key) => values.flatMap(value => {
    if (key === '[]') return Array.isArray(value) ? value : [];
    if (!isRow(value)) return [];
    if (key === '*') return Object.values(value);
    return Object.hasOwn(value, key) ? [value[key]] : [];
  }), rows);
}

function declares(schema: unknown, path: string): boolean {
  const rules = path.match(/[^.[\]]+|\[\]/g)!;
  let cursor = schema;
  for (const key of rules) {
    if (!isRow(cursor)) return false;
    const properties = cursor['properties'];
    cursor = key === '[]' ? cursor['items'] : key === '*' ? cursor['additionalProperties']
      : isRow(properties) && Object.hasOwn(properties, key) ? properties[key] : undefined;
  }
  return isRow(cursor);
}

const phase = process.argv[2];
assert(phase === 'before' || phase === 'after', 'Pass before or after.');
const evidence = resolve(workspace, 'test-results/deep-contracts');
mkdirSync(evidence, { recursive: true });
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as { actors: ActorReference[] };
const baseline = resolve(evidence, 'baseline.json');
if (phase === 'before') {
  const { actors } = read(resolve(workspace, 'audit/actor-reference-gap-matrix.json'));
  writeFileSync(baseline, JSON.stringify({ actors: actors.filter(actor => deepContractInputs[actor.number]) }, null, 2), { flag: 'wx' });
}
const { actors } = read(baseline);
const results = actors.map(actor => {
  const definition = definitions.get(actor.id)!;
  const input = deepContractInputs[actor.number]!;
  const execution = execute(definition, input);
  const { pathsOnlyInExample, sharedPathsWithDifferentSampleTypes, primaryExampleFieldTypes } = actor.outputContract;
  const paths = [...pathsOnlyInExample, ...sharedPathsWithDifferentSampleTypes.map(({ path }) => path)];
  const checks = paths.map(path => {
    const observedTypes = [...new Set(valueAt(execution.rows, path).map(typeOf))].sort();
    const referenceTypes = primaryExampleFieldTypes[path]!;
    const status = observedTypes.length === 0 ? 'MISSING_IN_RICH_OUTPUT'
      : observedTypes.some(type => referenceTypes.includes(type)) ? 'SUPPORTED_ON_RICH_FIXTURE' : 'TYPE_DIFFERS';
    return { path, referenceTypes, observedTypes, declaredInSchema: declares(definition.outputSchema, path), status };
  });
  return { number: actor.number, id: actor.id, input, source: execution.source, rows: execution.rows, checks };
});
writeFileSync(resolve(evidence, `${phase}.json`), JSON.stringify({ scope: 'actual local execution with synthetic records', results }, null, 2));
for (const actor of results) {
  const pending = actor.checks.filter(check => check.status !== 'SUPPORTED_ON_RICH_FIXTURE');
  console.log(`${actor.id}: ${actor.checks.length - pending.length}/${actor.checks.length} type matches.`,
    pending.map(check => `${check.path} (${check.status})`).join(', '));
}

if (phase === 'after') {
  const prior = JSON.parse(readFileSync(resolve(evidence, 'before.json'), 'utf8')) as { results: typeof results };
  const batch = execute(definitions.get('10-mass-profile-posts')!, batchCursorInput);
  const [cursor] = valueAt(batch.rows, 'metadata.pagination_token');
  assert(typeof cursor === 'string' && cursor.startsWith('v1.'));
  const resumed = execute(definitions.get('09-profile-posts')!, { username: profile, limit: 1, page_number: 2,
    pagination_token: cursor, sourceData: batchCursorInput['sourceData'] });
  assert.deepEqual(valueAt(resumed.rows, 'data.posts[].urn'), ['8900000000000000013']);
  assert.deepEqual(valueAt(resumed.rows, 'data.pagination_token'), [null]);
  const adjudicated = results.map(({ number, id, checks }) => ({ number, id, checks: checks.map(check => {
    const original = prior.results.find(actor => actor.number === number)?.checks.find(item => item.path === check.path);
    assert(original, `Missing before evidence for ${id} ${check.path}`);
    const alreadySupported = original.status === 'SUPPORTED_ON_RICH_FIXTURE';
    const sourceDependent = number === 18 && ['metadata', 'metadata.pagination_token'].includes(check.path);
    const localCursor = number === 10 && check.path === 'metadata.pagination_token';
    const reason = sourceDependent ? 'UPSTREAM_SOURCE_DEPENDENT' : localCursor ? 'LOCAL_CONTINUATION_CONFIRMED'
      : alreadySupported ? 'SUPPORTED_BEFORE_SPRINT' : check.status === 'SUPPORTED_ON_RICH_FIXTURE' ? 'CORRECTED' : 'UNKNOWN';
    return { ...check, baselineTypeMatch: alreadySupported, declaredBefore: original.declaredInSchema,
      status: sourceDependent ? 'BLOCKED' : localCursor || check.status === 'SUPPORTED_ON_RICH_FIXTURE' ? 'SYNTHETIC_TEST_PASSED' : 'UNKNOWN',
      reason, exampleOnlyAtBaseline: actors.find(actor => actor.number === number)!.outputContract.pathsOnlyInExample.includes(check.path) };
  }) }));
  const counts = adjudicated.flatMap(actor => actor.checks);
  writeFileSync(resolve(evidence, 'adjudication.json'), JSON.stringify({
    scope: 'Actual local handler outputs compared with documented example paths',
    summary: { reviewed: counts.length, exampleOnly: counts.filter(check => check.exampleOnlyAtBaseline).length,
      supportedBefore: counts.filter(check => check.baselineTypeMatch).length,
      schemaDeclarationsAdded: counts.filter(check => !check.declaredBefore && check.declaredInSchema).length,
      sourceDependent: counts.filter(check => check.status === 'BLOCKED').length },
    localCursorEvidence: { source: batch.source, batchRows: batch.rows, continuationRows: resumed.rows },
    results: adjudicated,
  }, null, 2));
}
