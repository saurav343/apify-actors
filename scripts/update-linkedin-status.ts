import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { linkedinCapabilities } from '../packages/backend/src/acquisition.ts';
import { loadManifest, saveManifest, workspace } from './portfolio.ts';

const proof = 'test-results/linkedin-scope';
const matrixPath = 'audit/actor-reference-gap-matrix.json';
const referencePath = 'API MESTRO/reference-index.json';
const contractsPath = 'audit/normalized-actor-contracts.json';
const dashboard = 'audit/linkedin-product-status.md';

const requirements: Record<string, [string, string, string]> = {
  profile_details: ['Member URL, username or permitted Person ID',
    'Approved member profile read access, consent and verified URL-to-Person-ID resolution for each requested member.',
    'Live profile history, extended fields, and per-member batch completeness.'],
  company_details: ['Company URLs, slugs or organization IDs',
    'Approved Organization Lookup access. A qualifying organization role is needed for restricted fields.',
    'Full company fields, funding and employee counts need source coverage beyond basic lookup.'],
  profile_search: ['Name, location and current job title filters',
    'A permitted searchable member corpus or an approved search integration covering these filters and export.',
    'Cross-member discovery, ranking, completeness and upstream paging.'],
  company_search: ['Keyword, industry, location, size and page controls',
    'A permitted organization search source covering those filters and pagination. Exact vanity-name lookup provides a narrower scope.',
    'Keyword discovery, platform ranking and live filter coverage.'],
  profile_full_sections: ['Multiple member identifiers and optional locale',
    'Consented full-section member access, or approved portability access for eligible members with suitable field and export permissions.',
    'Full experience and education, skills, recommendations, languages, and upstream localized fields.'],
  company_employees: ['Company identifier and job title or result limit',
    'Authorized person-level employee roster data with verified employment and permission to retain and export it.',
    'Live employee enumeration, role filters over a real roster, and coverage of current affiliations.'],
  company_posts: ['Company identifiers with single or batch paging and limits',
    'Approved Community Management app, appropriate page role and organization social-read permission for each organization.',
    'Real post retrieval, upstream continuation, media availability, and per-company batch limits.'],
  member_posts: ['Profile identifiers with per-profile limits and supported pagination',
    'Restricted authenticated member-feed read approval, consent, and a verified mapping from profile selector to authorized Person URN.',
    'Real member post retrieval, upstream cursors and multi-member collection scope.'],
  post_search: ['Keyword, date, author, company and industry filters',
    'A permitted searchable LinkedIn post index with the requested scope, fields and export rights.',
    'Network-wide discovery, rank behavior, and upstream filters and pagination.'],
  post_details: ['Post URLs, numeric IDs or supported URNs',
    'Approved post-read access within the granted member or organization scope and verified public URL-to-post-URN resolution.',
    'Live post content, full media or reshare metadata, and missing-post behavior.'],
  job_search: ['Keywords, company, location, workplace, date and application filters',
    'A permitted LinkedIn jobs search source covering job IDs, filters and downstream use. Job Posting API approval alone does not establish this access.',
    'Actual LinkedIn job discovery, ranking, pagination and application filter accuracy.'],
  job_details: ['LinkedIn job URLs or IDs in a batch',
    'A permitted read source that resolves LinkedIn listing IDs and covers display and export of job details.',
    'Live LinkedIn job details, Easy Apply, views and application statistics.'],
  member_reactions: ['Member URL, username or ID with a per-member limit',
    'Consented member activity access that enumerates reactions across the approved post scope.',
    'Member-wide reaction discovery and genuine pagination tokens.'],
  post_reactions: ['Post URLs or IDs, reaction type, page and limit',
    'Approved social-feed read permission for the post, its routable URN, and permission to export reactor fields.',
    'Actual reaction pagination, reactor completeness and live error behavior.'],
  member_comments: ['Profile URLs or usernames with a per-member limit',
    'Consented author-level access to comment activity across the approved scope, including parent post identity.',
    'Member-wide comment discovery and upstream comment metadata and cursor.'],
  post_comments_and_replies: ['Post URLs or IDs, sort order, page and limit',
    'Approved social-feed read access to the post, comments and replies. Participant fields need permitted downstream use.',
    'Live reply traversal, ranking, page boundaries and participant fields.'],
  post_reshares: ['Post URLs or IDs, page and limit',
    'A permitted source that can enumerate reshares by original post across the required scope.',
    'Live reverse reshare lookup, reposter metadata and upstream pagination.'],
};

interface Ref { number: number; id: string; competitorId: string; referenceFolder: string; implementation: string; handler: string }
interface Report { numPassedTests: number; numFailedTests: number; testResults: { assertionResults: { fullName: string; status: string }[] }[] }
interface Gap { id: string; outputContract: { status: string }; gaps: string[]; linkedinProduct?: unknown }
const read = <T>(file: string): T => JSON.parse(readFileSync(resolve(workspace, file), 'utf8')) as T;
const write = (file: string, data: unknown): void => writeFileSync(resolve(workspace, file), `${JSON.stringify(data, null, 2)}\n`);
const refs = read<{ actors: Ref[] }>(referencePath).actors;
const matrix = read<{ actors: Gap[]; linkedinDashboard?: string }>(matrixPath);
const manifest = loadManifest();
const gate = read<{ checks: { actor: string; status: number; error: string }[] }>(`${proof}/source-gate.json`).checks;
const exportProof = `${proof}/exports/export-validation.json`;
const exports = read<{ fileCount: number; actors: { id: string; status: string }[] }>(exportProof);
const suite = read<Report>(`${proof}/suite.json`);
const testNames = (report: Report) => report.testResults.flatMap(file => file.assertionResults.filter(test => test.status === 'passed').map(test => test.fullName));
const baseline = testNames(read<Report>('test-results/nyc-open-data/suite.json'));
const current = new Set(testNames(suite));
assert.equal(baseline.length, 171);
assert(baseline.every(name => current.has(name)));
assert.equal(suite.numFailedTests, 0);
assert.equal(refs.length, 20);
assert.equal(exports.fileCount, 120);
assert.equal(read<{ status: string }>(`${proof}/browser/browser-report.json`).status, 'PASSED');
const standalone = read<{ checks: { number: number; status: string }[] }>('test-results/standalone-summary.json');

const statusRows = refs.map(ref => {
  const capability = linkedinCapabilities[ref.id];
  const target = capability && requirements[capability];
  const gap = matrix.actors.find(entry => entry.id === ref.id);
  const actor = manifest.actors.find(entry => entry.number === ref.number);
  assert(capability && target && gap && actor);
  assert(gate.some(check => check.actor === ref.id && check.status === 422 && check.error === 'LIVE_SOURCE_BLOCKED'));
  assert(exports.actors.some(check => check.id === ref.id && check.status === 'SYNTHETIC_TEST_PASSED'));
  assert(standalone.checks.some(check => check.number === ref.number && check.status === 'PASSED'));
  const [selectors, remainingBlocker, missing] = target;
  const result = { actorId: ref.id, capability, reference: { folder: ref.referenceFolder, competitorId: ref.competitorId }, selectors,
    inputContractStatus: 'SYNTHETIC_TEST_PASSED', outputContractStatus: gap.outputContract.status,
    acquisitionStatus: 'BLOCKED', processingStatus: 'SYNTHETIC_TEST_PASSED', liveExecutionStatus: 'BLOCKED',
    dataAccuracyStatus: 'BLOCKED', exportStatus: 'SYNTHETIC_TEST_PASSED',
    missingFeatures: [missing], remainingBlockers: [remainingBlocker],
    evidence: { normalizedContract: contractsPath, references: referencePath, implementation: ref.implementation, handler: ref.handler,
      localTests: `${proof}/suite.json`, browser: `${proof}/browser/browser-report.json`, acquisitionGate: `${proof}/source-gate.json`, exports: exportProof },
  };
  gap.linkedinProduct = result;
  Object.assign(actor, { linkedinProduct: result });
  return result;
});
matrix.linkedinDashboard = dashboard;
write(matrixPath, matrix);
Object.assign(manifest, { linkedinProduct: { status: 'BLOCKED', verifiedActors: 0, actors: 20, baselineTestsPreserved: 171,
  testsPassed: suite.numPassedTests, dashboard, evidence: `${proof}/source-gate.json`, excludeExperimentalSources: true } });
const experiment = manifest as typeof manifest & { acquisitionPilot?: { enabledByDefault?: boolean; linkedinParity?: string } };
if (experiment.acquisitionPilot) Object.assign(experiment.acquisitionPilot, { enabledByDefault: false, linkedinParity: 'NOT_APPLICABLE' });
saveManifest(manifest);
const rows = statusRows.map(row => `| ${row.actorId} | ${row.selectors} | ${row.outputContractStatus} | ${row.missingFeatures[0]} | ${row.remainingBlockers[0]} |`);
writeFileSync(resolve(workspace, dashboard), [
  '# LinkedIn product status', '',
  'The default Studio flow accepts each Actor’s LinkedIn inputs. Offline handling uses explicitly supplied records. The NYC adapter is a disabled-by-default experiment with its own evidence.', '',
  '| Completion measure | Actors | Evidence |', '| --- | ---: | --- |',
  `| Processing engines | 20/20 | Local synthetic suite and standalone runs |`,
  '| Studio forms | 20/20 | Chrome and loopback API |', '| Export functionality | 20/20 | 120 locally generated files independently parsed |',
  '| Complete competitor parity | 0/20 | Output contracts have partial or unknown evidence |',
  '| Actual LinkedIn acquisition | 0/20 | All selector-only requests returned `LIVE_SOURCE_BLOCKED` |',
  '| Fully verified LinkedIn Actors | 0/20 | Live accuracy and acceptance tests await a permitted source |', '',
  '## Execution path', '',
  'Studio validates and sends the Actor-specific selectors to `POST /api/actors/{id}/run`. The backend checks the selected source before the Actor runs. Selector-only requests reach the LinkedIn source gate. Offline requests load and validate the supplied JSON or supported profile HTML, run the Actor-specific handler and validate the result. Studio displays and exports the returned rows. Duration and provenance displayed for an experimental run belong to that source.', '',
  `TypeScript suite passed ${suite.numPassedTests} tests with all 171 baseline tests present. Sources for the required permissions and data are described in the [acquisition review](../research/data-acquisition/linkedin-capability-access.md).`, '',
  '| Actor | Intended selectors | Output contract | Remaining live behavior | Access or data needed |', '| --- | --- | --- | --- | --- |', ...rows, '',
  '[Reference index](../API%20MESTRO/reference-index.json) · [Normalized contracts](normalized-actor-contracts.json) · [Gap matrix](actor-reference-gap-matrix.json) · [Release manifest](../release-manifest.json) · [Selector responses](../test-results/linkedin-scope/source-gate.json) · [Export validation](../test-results/linkedin-scope/exports/export-validation.json)', '',
].join('\n'));
console.log(`Updated the matrix, dashboard and manifest for ${statusRows.length} LinkedIn Actors.`);
