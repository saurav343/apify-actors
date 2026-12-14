import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execute } from '@linkedin-actors/core';
import type { Row } from '@linkedin-actors/core';
import { definitions } from '../packages/backend/src/catalog.ts';
import { expectedField, smokeFixtures } from '../packages/core/test/fixtures.ts';

const output = resolve('test-results/profile-audit');
await mkdir(output, { recursive: true });
const source = JSON.parse(await readFile('audit/fixtures/controlled-dataset.json', 'utf8')) as { datasetType: string; profiles: Row[] };
assert.equal(source.datasetType, 'synthetic');
const run = (id: string, input: Row) => execute(definitions.get(id)!, input).rows;
const full = source.profiles[0]!;
const slug = 'syn-aarav-sharma';
const profileUrl = `https://www.linkedin.com/in/${slug}/`;
const details = run('01-profile-detail', { username: profileUrl, sourceData: { profiles: source.profiles } })[0]!;
const search = run('03-profile-search', { firstname: 'Aarav', location: '560001', sourceData: { profiles: source.profiles } });
assert.equal(search[0]?.['public_identifier'], slug);
const batch = run('05-profile-batch', { usernames: [profileUrl, 'clara.moreau', 'synthetic-absent'], sourceData: { profiles: source.profiles } })[0]!;
assert.deepEqual((batch['results'] as Row)[slug], details);
assert.equal(batch['totalProcessed'], 2);
assert.deepEqual(batch['failedUsernames'], ['synthetic-absent']);
const fullSections = run('06-profile-full-sections', { usernames: [String((details['basic_info'] as Row)['public_identifier'])], sourceData: { profiles: [full] } })[0]!;
assert.deepEqual(fullSections['basic_info'], details['basic_info']);
assert.deepEqual(fullSections['experience'], full['experience']);
assert.deepEqual(fullSections['skills'], full['skills']);

const author = { username: slug, profile_url: profileUrl, name: 'Synthetic Audit' };
const postId = '7012345678901234567';
const separateId = '7012345678901234568';
const commentId = '7012345678901234569';
const posts = [{ id: postId, text: 'Café 明 · controlled synthetic post', author },
  { id: separateId, text: 'Separate synthetic profile', author: { username: 'synthetic-other' } }];
const feed = run('09-profile-posts', { username: profileUrl, sourceData: { posts } })[0]?.['data'] as { posts: Row[] };
assert.deepEqual(feed.posts.map(post => post['urn']), [postId]);
const resolvedPost = feed.posts[0]?.['urn'];
const batchFeed = run('10-mass-profile-posts', { usernames: [slug, profileUrl, 'synthetic-other'], sourceData: { posts } });
assert.equal(batchFeed.length, 2);
assert.deepEqual((batchFeed[0]?.['posts'] as Row[]).map(post => post['urn']), [postId]);
assert.deepEqual((batchFeed[1]?.['posts'] as Row[]).map(post => post['urn']), [separateId]);
const reactions = [{ post_id: resolvedPost, reaction_type: 'LIKE', reactor: author, post: posts[0] }];
const comments = [{ post_id: resolvedPost, comment_id: commentId, text: 'Controlled synthetic comment', author, post: posts[0] }];
const profileActivity = run('16-profile-reactions', { usernames: [profileUrl], sourceData: { reactions } });
assert.equal(((profileActivity[0]?.['reactions'] as Row[])[0]?.['post'] as Row)?.['id'], postId);
const profileComments = run('18-profile-comments', { usernames: [slug], sourceData: { comments } });
assert.equal((profileComments[0]?.['comments'] as Row[])[0]?.['comment_id'], commentId);
const postDetail = run('13-post-detail', { post_urls: [resolvedPost], sourceData: { posts } });
assert.equal((postDetail[0]?.['post'] as Row)?.['id'], postId);
const postReactions = run('17-post-reactions', { post_urls: [resolvedPost], sourceData: { reactions } });
assert.equal((postReactions[0]?.['_metadata'] as Row)['post_input'], postId);
const postComments = run('19-post-engagements', { postIds: [resolvedPost], sourceData: { comments } });
assert.equal(postComments[0]?.['comment_id'], commentId);
await writeFile(resolve(output, 'synthetic-results.json'), JSON.stringify({
  details, search, batch, fullSections, feed, batchFeed, profileActivity, profileComments, postDetail, postReactions, postComments,
}, null, 2));
const allActors = [...definitions].map(([id], index) => {
  const rows = run(id, smokeFixtures[index + 1]!);
  assert.equal(rows.length, 1);
  assert.ok(Object.hasOwn(rows[0]!, expectedField[index + 1]!));
  return { id, status: 'SYNTHETIC_TEST_PASSED', count: rows.length };
});

function shape(value: unknown, path = '', types = new Map<string, Set<string>>(), redacted = false): Map<string, Set<string>> {
  let type: string = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (redacted && typeof value === 'string') {
    if (value === '<OBSERVED_BOOL>') type = 'boolean';
    else if (/^<OBSERVED_INT(?:_[A-Z_]+)?>$/.test(value)) type = 'number';
  }
  if (path) {
    const current = types.get(path) ?? new Set<string>();
    current.add(type);
    types.set(path, current);
  }
  if (Array.isArray(value)) for (const item of value) shape(item, `${path}[]`, types, redacted);
  else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) if (!key.startsWith('_')) shape(item, path ? `${path}.${key}` : key, types, redacted);
  }
  return types;
}

const reference = JSON.parse(await readFile('actor-01/evidence/competitor/output.json', 'utf8')) as Row[];
const observed = shape(reference[0], '', undefined, true);
const actual = shape(details);
const comparison = [...observed].map(([path, expected]) => {
  const local = actual.get(path);
  return { path, competitorTypes: [...expected], localTypes: [...(local ?? [])],
    status: !local ? 'ABSENT_IN_SYNTHETIC_SAMPLE' : [...expected].some(type => local.has(type)) ? 'SHARED_TYPE' : 'DIFFERENT_SAMPLE_TYPES' };
});
assert.deepEqual(Object.keys(reference[0]!).filter(key => !key.startsWith('_')).sort(), Object.keys(details).sort());
await writeFile(resolve(output, 'field-comparison.json'), JSON.stringify({
  evidence: 'actor-01/evidence/competitor/output.json', scope: 'One saved redacted competitor output vs one local synthetic result. Shape only. OBSERVED_BOOL and OBSERVED_INT markers represent their recorded types.',
  topLevelSections: Object.keys(details).sort(), comparison,
}, null, 2));

const performanceCases = [1, 100, 1000].map(count => {
  const profiles = Array.from({ length: count }, (_, index) => ({ basic_info: { public_identifier: `syn-load-${index}`, first_name: `Fixture ${index}` } }));
  const input = { usernames: profiles.map(profile => profile.basic_info.public_identifier), sourceData: { profiles } };
  run('05-profile-batch', input);
  const samples = Array.from({ length: 12 }, () => {
    const rssBefore = process.memoryUsage.rss();
    const then = performance.now();
    const result = run('05-profile-batch', input)[0]!;
    const elapsedMs = performance.now() - then;
    const rssAfter = process.memoryUsage.rss();
    assert.equal(result['totalProcessed'], count);
    assert.equal(result['totalFailed'], 0);
    return { elapsedMs, rssBefore, rssAfter };
  });
  const sorted = samples.map(sample => sample.elapsedMs).sort((left, right) => left - right);
  return { count, inputBytes: Buffer.byteLength(JSON.stringify(input)), p50Ms: (sorted[5]! + sorted[6]!) / 2,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1], samples };
});
const large = Array.from({ length: 1000 }, (_, index) => ({ basic_info: { public_identifier: `syn-large-${index}`, about: 'x'.repeat(9000) } }));
assert.throws(() => run('05-profile-batch', { usernames: large.map(row => row.basic_info.public_identifier), sourceData: { profiles: large } }),
  { code: 'DATA_LIMIT' });
await writeFile(resolve(output, 'cross-actor.json'), JSON.stringify({
  recordedAt: new Date().toISOString(), datasetType: 'synthetic', liveAcquisition: 'BLOCKED', allActors,
  linkedProfileActors: ['01', '03', '05', '06', '09', '10', '16', '18'], linkedPostActors: ['13', '17', '19'],
  checks: ['Identity matched across profile details, search, batch and full sections', 'Post ID and author scope preserved across profile and post Actors',
    'Mixed profile batch retained successes and reported a missing profile', 'A rich 1,000-profile payload exceeded the 8 MiB limit and returned DATA_LIMIT'],
  performance: { node: process.version, processPeakRssKiB: process.resourceUsage().maxRSS, notes: 'Handler end-to-end including schema and projection. RSS covers the process, not an Actor allocation.', cases: performanceCases },
}, null, 2));
console.log('20 synthetic Actor checks, cross-Actor identity, saved benchmark shape, and batch measurements recorded.');
