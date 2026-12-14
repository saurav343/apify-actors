import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { definitions } from '../packages/backend/src/catalog.ts';
import { execute, isRow, type Row } from '../packages/core/src/index.ts';
import { smokeFixtures } from '../packages/core/test/fixtures.ts';
import { loadManifest, workspace } from './portfolio.ts';

const library = 'API MESTRO';
const research = 'competitor-research/public-research';
const evidence = 'test-results/reference-audit';
const deepEvidence = 'test-results/deep-contracts';
const sourceGate = 'test-results/batch-automation/live-source-gate.json';
const comparison = 'test-results/profile-audit/field-comparison.json';
const parity = `${research}/feature-parity-matrix.md`;
const reuseMapping = process.argv.includes('--reuse-mapping');

function read(path: string): string {
  return readFileSync(join(workspace, path), 'utf8').replace(/^\uFEFF/, '');
}

function json<T>(path: string): T {
  return JSON.parse(read(path)) as T;
}

function original(path: string, expectJson: boolean) {
  let bytes: Buffer;
  try {
    bytes = readFileSync(join(workspace, path));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return { file: { path, status: 'MISSING', bytes: null, sha256: null }, content: '' };
  }
  const content = bytes.toString('utf8').replace(/^\uFEFF/, '').trim();
  const file = { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), status: 'PRESENT' };
  if (!content) file.status = 'EMPTY';
  else if (expectJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      file.status = 'MALFORMED_JSON';
    }
    if (file.status === 'PRESENT') {
      const records = Array.isArray(parsed) ? parsed : [parsed];
      if (records.length && records.every(record => isRow(record) && Object.keys(record).length)) {
        file.status = 'PARSED';
        const schema = isRow(parsed) && (typeof parsed['$schema'] === 'string' ||
          parsed['type'] === 'object' && isRow(parsed['properties']));
        return { file, content, records: schema ? undefined : records as Row[], schema };
      }
      file.status = 'INCOMPLETE_JSON';
    }
  }
  return { file, content };
}

function normalize(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

interface Competitor {
  number: number;
  id: string;
  title: string;
  slug: string;
  storeUrl: string;
  folder: string;
}

const snapshots = json<{ actors: Competitor[] }>(`${research}/actor-catalog.json`).actors.map(actor => ({
  ...actor, path: `${research}/${actor.folder}`,
  readme: reuseMapping ? '' : normalize(read(`${research}/${actor.folder}/README.md`)),
}));

function rank(content: string) {
  const lines = [...new Set(content.split(/\r?\n/).slice(0, 35).map(normalize).filter(line => line.length >= 24))];
  return snapshots.map(snapshot => ({ snapshot, score: lines.filter(line => snapshot.readme.includes(line)).length }))
    .sort((left, right) => right.score - left.score);
}

const directories = readdirSync(join(workspace, library), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && /^output structure actor(?:[1-9]|1\d|20)$/.test(entry.name));
interface CachedReference {
  number: number;
  referenceFolder: string;
  referenceReadme: { sha256: string | null };
  referenceOutputJson: { sha256: string | null };
  mappingEvidence: { path: string; matchedLines: number; runnerUpLines: number };
}

const cached = reuseMapping ? json<{ actors: CachedReference[] }>(`${library}/reference-index.json`).actors : [];
const folders = directories.map(({ name }) => {
  const path = `${library}/${name}`;
  const readme = original(`${path}/readme.md`, false);
  const output = original(`${path}/output_Structure.json`, true);
  const textOutput = output.file.status === 'MALFORMED_JSON' && !/^[{[]/.test(output.content);
  const observation = { path, readme: readme.file, output: output.file, records: output.records,
    formalOutputSchema: output.schema === true,
    formatIssue: textOutput ? 'README prose stored as JSON' : output.file.status === 'MALFORMED_JSON' ? 'Invalid JSON syntax' : null };
  if (reuseMapping) {
    const entry = cached.find(reference => reference.referenceFolder === path);
    assert(entry, `Missing saved mapping for ${path}`);
    assert.equal(readme.file.sha256, entry.referenceReadme.sha256, `Source README changed in ${path}`);
    assert.equal(output.file.sha256, entry.referenceOutputJson.sha256, `Source JSON changed in ${path}`);
    return { ...observation, competitorNumber: entry.number, matchedLines: entry.mappingEvidence.matchedLines,
      runnerUpLines: entry.mappingEvidence.runnerUpLines, identityEvidence: entry.mappingEvidence.path };
  }
  const ranked = rank(readme.content ? readme.content : output.content);
  const [best, runnerUp] = ranked;
  assert(best && runnerUp && best.score >= 4 && best.score > runnerUp.score,
    `Reference folder identity needs review: ${path}`);
  if (textOutput) assert.equal(rank(output.content)[0]?.snapshot.number, best.snapshot.number, `Conflicting reference documents in ${path}`);
  return { ...observation,
    competitorNumber: best.snapshot.number, matchedLines: best.score, runnerUpLines: runnerUp.score,
    identityEvidence: readme.content ? readme.file.path : output.file.path };
});

type Schema = { properties?: Record<string, Row>; required?: string[] };
const constraints = ['type', 'default', 'enum', 'format', 'pattern', 'minimum', 'maximum', 'minItems', 'maxItems',
  'minLength', 'maxLength', 'nullable', 'uniqueItems', 'items'];

function compareInputs(reference: Schema, local: Schema) {
  const refFields = reference.properties ?? {};
  const localFields = local.properties ?? {};
  const required = new Set(reference.required ?? []);
  const requiredLocally = new Set(local.required ?? []);
  return {
    fields: Object.entries(refFields).map(([field, referenceSpec]) => {
      const localSpec = localFields[field];
      const differences = Object.fromEntries(constraints.flatMap(rule => {
        const saved = referenceSpec[rule];
        const actual = localSpec?.[rule];
        return JSON.stringify(saved) === JSON.stringify(actual) ? [] : [[rule, { reference: saved ?? null, local: actual ?? null }]];
      }));
      const rules = Object.fromEntries(constraints.filter(rule => Object.hasOwn(referenceSpec, rule)).map(rule => [rule, referenceSpec[rule]]));
      if (Object.hasOwn(differences, 'default')) {
        // Record the difference without duplicating third-party example selectors.
        const display = (value: unknown) => Array.isArray(value) || typeof value === 'string' && value.length > 0
          ? '[see captured input schema]' : value;
        differences['default'] = { reference: display(referenceSpec['default']) ?? null, local: display(localSpec?.['default']) ?? null };
        rules['default'] = display(rules['default']);
      }
      return { field, referenceRequired: required.has(field), localRequired: requiredLocally.has(field),
        rules, differences, status: !localSpec ? 'MISSING' : Object.keys(differences).length || required.has(field) !== requiredLocally.has(field)
          ? 'PARTIAL' : 'MATCHES_SCHEMA' };
    }),
    localExtensions: Object.keys(localFields).filter(field => !Object.hasOwn(refFields, field)),
  };
}

function fieldTypes(rows: Row[], keyedResults = false): Record<string, string[]> {
  const paths = new Map<string, Set<string>>();
  function visit(value: unknown, path: string): void {
    const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    if (path) paths.set(path, (paths.get(path) ?? new Set()).add(type));
    if (Array.isArray(value)) for (const item of value) visit(item, `${path}[]`);
    else if (isRow(value)) {
      for (const [key, child] of Object.entries(value)) {
        const segment = keyedResults && path === 'results' ? '*' : key;
        visit(child, path ? `${path}.${segment}` : segment);
      }
    }
  }
  for (const row of rows) visit(row, '');
  return Object.fromEntries([...paths.entries()].sort(([left], [right]) => left.localeCompare(right))
    .map(([path, types]) => [path, Array.from(types).sort()]));
}

const discrepancies: Record<number, string[]> = {
  1: ['The README uses a /company/ URL example for a member lookup. The local Actor accepts the documented member identifier.'],
  5: ['The README uses a 100-profile example and states a 1,000-profile maximum. The captured input schema sets the maximum to 1,000.'],
  14: ['The README illustrates location_id. The captured input calls the field location, and the Actor accepts a location ID in that field.'],
  16: ['The README also mentions a 100-result maximum. The captured schema allows up to 3,000 per profile.'],
  17: ['The README gives a default limit of 50. The captured schema and our Actor use 100.'],
};
const unresolved: Record<number, string> = {
  1: 'Live field accuracy and unpublished fields require a permitted source. Email discovery remains disabled.',
  3: 'Competitor ranking and live query recall remain unmeasured. Email discovery remains disabled.',
  5: 'Competitor failures and per-profile envelopes remain unmeasured. Email discovery remains disabled.',
  6: 'Localization uses supplied translations. Live locales, field completeness and email discovery are unavailable.',
  9: 'Continuation tokens are generated for the local corpus. Competitor cursor interoperability remains unverified.',
  10: 'The batch token represents a local continuation when more supplied records exist. Actor 09 can resume that profile with the same source and limit. The upstream cursor contract remains unknown.',
  16: 'The README illustrates metadata.pagination_token. Local output has no upstream cursor to report.',
  18: 'The JSON sample includes metadata.pagination_token. Local output has no upstream cursor to report.',
  19: 'Reply nesting uses parent IDs in dataset rows. Live tie-breaking, paging and billable units remain unmeasured.',
};

interface DeepCheck { path: string; status: string; declaredInSchema: boolean }
interface DeepProof { number: number; checks: DeepCheck[] }
const deep = json<{ results: DeepProof[] }>(`${deepEvidence}/adjudication.json`).results;

function savedJobExample(path: string, kind: 'search' | 'detail'): Row | undefined {
  for (const fence of read(path).matchAll(/```json\r?\n([\s\S]*?)```/g)) {
    const body = fence[1]!;
    // The visible Jobs Search sample uses an ellipsis comment and an explicit Boolean alternative.
    // Parse a representative Boolean only to infer the documented type. No sample values are emitted.
    const example = kind === 'search' ? body.replace(/^\s*\/\/ \.\.\. more jobs[ \t]*\r?$/mu, '')
      .replace(/("is_easy_apply"\s*:\s*)true\/false\b/u, '$1true') : body;
    let candidate: unknown;
    try { candidate = JSON.parse(example); } catch { continue; }
    if (isRow(candidate) && (kind === 'search' ? Array.isArray(candidate['results']) : isRow(candidate['job_info']))) return candidate;
  }
  return undefined;
}

assert.equal(definitions.size, 20);
assert.equal(snapshots.length, 20);
assert.equal(folders.length, 20);
const byNumber = new Map(folders.map(folder => [folder.competitorNumber, folder]));
assert.equal(byNumber.size, folders.length, 'A reference competitor was mapped more than once');
const parityText = read(parity);
const gate = json<{ checks: { actor: string; status: number; error: string }[] }>(sourceGate);
const entries = loadManifest().actors.map(actor => {
  const { number, actorName, implementationPath } = actor;
  const snapshot = snapshots.find(item => item.number === number);
  const folder = byNumber.get(number);
  assert(snapshot && folder);
  assert.equal(snapshot.storeUrl, actor.referenceActor);
  const id = implementationPath.slice('actors/'.length);
  const definition = definitions.get(id);
  assert(definition);
  assert(gate.checks.some(check => check.actor === id && check.status === 422 && check.error === 'LIVE_SOURCE_BLOCKED'));
  const implementation = `${implementationPath}/actor.ts`;
  const handler = `packages/domains/src/${actor.workstream}.ts`;
  const inputSchema = `${implementationPath}/.actor/input_schema.json`;
  const outputSchema = `${implementationPath}/.actor/dataset_schema.json`;
  const storageOutput = `${implementationPath}/.actor/output_schema.json`;
  assert(read(implementation).includes(`'@linkedin-actors/domains/${actor.workstream}'`));
  read(handler);
  assert.equal(json<{ name: string }>(`${implementationPath}/.actor/actor.json`).name, actorName);
  assert.deepEqual(json(inputSchema), definition.inputSchema);
  assert.deepEqual(json<{ fields: Row }>(outputSchema).fields, definition.outputSchema);
  json(storageOutput);
  const tests = [`packages/domains/test/${actor.workstream}.test.ts`, 'packages/core/test/portfolio.test.ts',
    'packages/backend/test/server.test.ts', 'Frontend/test/studio.test.ts'];
  if (deep.some(item => item.number === number)) tests.push('packages/core/test/deep-contract.test.ts');
  tests.forEach(read);

  const savedInput = `${snapshot.path}/input-schema.json`;
  const savedOutputNote = `${snapshot.path}/output-schema.json`;
  const outputEvidence = json<{ publicContractClues: string; sourceUrls: string[]; publishedResultSchema: Row | null }>(savedOutputNote);
  assert(outputEvidence.sourceUrls.includes(snapshot.storeUrl));
  const actorReference = parityText.split(/\r?\n/).find(line => line.startsWith(`| ${String(number).padStart(2, '0')} [`));
  assert(actorReference);
  const [, , pagination, batch, acceptance] = actorReference.split('|').map(value => value.trim());
  const fixture = smokeFixtures[number];
  assert(fixture);
  const { rows: syntheticRows } = execute(definition, fixture);
  const syntheticShape = fieldTypes(syntheticRows, number === 5);
  const sampleShape = folder.records ? fieldTypes(folder.records, number === 5) : null;
  const jobKind = number === 14 ? 'search' : number === 15 ? 'detail' : undefined;
  const docExample = jobKind && savedJobExample(`${snapshot.path}/README.md`, jobKind);
  if (jobKind) assert(docExample, `Saved job ${jobKind} illustration could not be read.`);
  const historicalTypes = number === 1 ? Object.fromEntries(json<{ comparison: { path: string; competitorTypes: string[] }[] }>(comparison)
    .comparison.filter(path => path.competitorTypes?.length).map(path => [path.path, path.competitorTypes])) : null;
  const normalizedOutput = {
    status: sampleShape || number === 1 || docExample ? 'PARTIAL' : 'UNKNOWN',
    evidenceKind: folder.formalOutputSchema ? 'PRIMARY_SCHEMA' : sampleShape ? 'PRIMARY_DOCUMENTED_EXAMPLE'
      : number === 1 ? 'SAVED_REDACTED_RUN' : jobKind === 'search' ? 'SAVED_DOCUMENTED_FRAGMENT'
      : docExample ? 'SAVED_DOCUMENTED_EXAMPLE' : 'SAVED_DOCUMENTATION',
    source: sampleShape ? folder.output.path : number === 1 ? comparison : docExample ? `${snapshot.path}/README.md` : savedOutputNote,
    observedFieldTypes: sampleShape ?? historicalTypes ?? (docExample ? fieldTypes([docExample]) : null),
    scope: outputEvidence.publicContractClues,
    unestablished: ['Complete output paths and optionality', 'Runtime error and null behavior', 'Live accuracy and collection limits'],
  };
  const documentedOnly = sampleShape && Object.keys(sampleShape).filter(path => !Object.hasOwn(syntheticShape, path));
  const sharedTypeDifferences = sampleShape && Object.entries(sampleShape).flatMap(([path, sampleTypes]) => {
    const localTypes = syntheticShape[path];
    return localTypes && !sampleTypes.some(type => localTypes.includes(type)) ? [{ path, sampleTypes, localTypes }] : [];
  });
  const index = { number, id, actorName, title: actor.title, competitorId: `apimaestro/${snapshot.slug}`,
    competitorStoreId: snapshot.id, competitorTitle: snapshot.title, competitorUrl: snapshot.storeUrl,
    referenceFolder: folder.path, referenceReadme: folder.readme, referenceOutputJson: folder.output,
    referenceOutputKind: folder.formalOutputSchema ? 'SCHEMA' : folder.records ? 'EXAMPLE' : null,
    referenceStatus: folder.readme.status === 'PRESENT' && folder.output.status === 'PARSED' ? 'READABLE_PAIR' : 'INCOMPLETE',
    mappingEvidence: { path: folder.identityEvidence, matchedLines: folder.matchedLines, runnerUpLines: folder.runnerUpLines },
    savedEvidence: { readme: `${snapshot.path}/README.md`, inputSchema: savedInput, outputNote: savedOutputNote,
      analysis: `${snapshot.path}/analysis.md`, historicalComparison: number === 1 ? comparison : null },
    implementation, handler, inputSchema, outputSchema, storageOutput, tests,
    knownSpecificationGaps: [folder.formatIssue, folder.readme.status !== 'PRESENT' ? 'Primary README content unavailable' : null,
      folder.output.status !== 'PARSED' ? 'Primary JSON output example unavailable' : null,
      !folder.formalOutputSchema && !outputEvidence.publishedResultSchema ? 'No formal output schema in the reference or saved evidence' : null,
      ...(discrepancies[number] ?? []), unresolved[number]].filter(Boolean),
  };
  const deepProof = deep.find(item => item.number === number);
  const inputContract = compareInputs(json(savedInput), definition.inputSchema as Schema);
  const normalized = { number, id, competitorId: index.competitorId, sourceFiles: index.savedEvidence,
    originalReferenceStatus: index.referenceStatus, fallbackReadme: folder.readme.status === 'PRESENT' ? folder.readme.path : index.savedEvidence.readme,
    input: { source: savedInput, fields: inputContract.fields.map(({ field, referenceRequired, rules }) => ({ field, referenceRequired, rules })),
      documentedPagination: pagination, documentedBatch: batch },
    output: normalizedOutput, unknowns: index.knownSpecificationGaps };
  const matrix = { number, id, competitorId: index.competitorId, referenceStatus: index.referenceStatus,
    documentedFeatures: { pagination, batch, acceptance, source: parity, outputClues: outputEvidence.publicContractClues },
    localProcessing: { status: 'SYNTHETIC_TEST_PASSED', scope: actor.supportedCapabilities, smokeRows: syntheticRows.length,
      evidence: `${deepEvidence}/suite.json`, tests },
    inputContract,
    outputContract: { status: normalizedOutput.status, evidenceKind: normalizedOutput.evidenceKind,
      declaredLocalFields: (definition.outputSchema as Schema).properties,
      primaryExampleFieldTypes: sampleShape, localSyntheticFieldTypes: syntheticShape,
      pathsOnlyInExample: documentedOnly, sharedPathsWithDifferentSampleTypes: sharedTypeDifferences },
    liveAcquisition: { status: 'BLOCKED', evidence: sourceGate },
    deepContractAudit: deepProof ? { evidence: `${deepEvidence}/adjudication.json`, findings: deepProof.checks } : null,
    unresolvedBehavior: unresolved[number] ? { status: 'PARTIAL', gap: unresolved[number] } : null,
    gaps: index.knownSpecificationGaps,
    regressionEvidence: number === 9 ? [`${evidence}/actor-09-before.json`, `${evidence}/actor-09-after.json`]
      : [7, 15, 19].includes(number) ? [`${evidence}/dataset-before.json`, `${evidence}/dataset-after.json`] : [],
  };
  return { index, matrix, normalized };
});

const actors = entries.map(entry => entry.index);
const files = actors.flatMap(actor => [actor.referenceReadme, actor.referenceOutputJson]);
const summary = { folders: folders.length, filesPresent: files.filter(file => file.status !== 'MISSING').length,
  nonemptyFiles: files.filter(file => file.bytes).length, emptyFiles: files.filter(file => file.status === 'EMPTY').length,
  missingFiles: files.filter(file => file.status === 'MISSING').length,
  malformedJson: files.filter(file => file.status === 'MALFORMED_JSON').length,
  parsedJson: files.filter(file => file.status === 'PARSED').length,
  readablePairs: actors.filter(actor => actor.referenceStatus === 'READABLE_PAIR').length,
  matchedActors: actors.length, reorderedMappings: actors.filter(actor => !actor.referenceFolder.endsWith(`actor${actor.number}`)).length };
const generated = 'node scripts/verify-actor-references.ts';
for (const [path, value] of [
  [`${library}/reference-index.json`, { generated, summary, actors }],
  ['audit/actor-reference-gap-matrix.json', { generated, inputEvidence: 'Saved competitor input schemas',
    normalizedContracts: 'audit/normalized-actor-contracts.json',
    outputEvidence: 'Types from documented samples and local synthetic smoke results. Differences reflect the samples and require further evidence before changing optional fields.',
    actors: entries.map(entry => entry.matrix) }],
  ['audit/normalized-actor-contracts.json', { generated, scope: 'Reference-derived contracts. Examples establish only their observed paths and types.',
    actors: entries.map(entry => entry.normalized) }],
] as const) writeFileSync(join(workspace, path), `${JSON.stringify(value, null, 2)}\n`);
console.log(summary);
