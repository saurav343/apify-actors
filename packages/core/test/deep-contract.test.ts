import { expect, test } from 'vitest';
import { definitions } from '../../backend/src/catalog.ts';
import { execute, type Row } from '../src/index.ts';
import { article, author, batchCursorInput, deepContractInputs, detailRow, document, postId, postedAt, postUrl, profile, richPost } from './deep-contract-fixtures.ts';

function run(number: number, input: Row) {
  const prefix = String(number).padStart(2, '0');
  const definition = [...definitions.values()].find(actor => actor.id.startsWith(`${prefix}-`))!;
  return execute(definition, input).rows;
}

test.each(Object.entries(deepContractInputs))('Actor %s processes the rich contract fixture locally', (number, input) => {
  expect(run(Number(number), input).length).toBeGreaterThan(0);
});

test('Actor 09 maps supplied cross-Actor facts to its post and reshare shape', () => {
  const { posted_at, post_type, ...post } = richPost;
  const { posted_at: originalDate, post_type: originalType, ...original } = post.reshared_post;
  const input = { username: profile, sourceData: { posts: [{ ...post, created_at: posted_at, type: post_type,
    author: { profileUrl: author.profile_url, firstName: author.first_name, lastName: author.last_name,
      profilePicture: author.profile_picture, headline: author.headline },
    reshared_post: { ...original, created_at: originalDate, type: originalType },
  }] } };
  expect(run(9, input)).toMatchObject([{ success: true, data: { pagination_token: null, posts: [{
    urn: postId, full_urn: richPost.full_urn, posted_at: postedAt, post_type, article, document,
    author: { profile_url: author.profile_url, first_name: author.first_name, last_name: author.last_name,
      profile_picture: author.profile_picture, headline: author.headline },
    media: richPost.media, stats: richPost.stats, reshared_post: richPost.reshared_post,
  }] } }]);
});

test('Actor 13 preserves supplied article, document and reshare data when reading a flat post', () => {
  expect(run(13, deepContractInputs[13]!)).toMatchObject([detailRow]);
});

test('Actor 13 accepts its nested post record as a source and resolves both reference formats', () => {
  expect(run(13, { post_urls: [postUrl, postId], sourceData: { posts: [detailRow] } })).toEqual([detailRow]);
});

test('Actor 13 rejects conflicting inner and outer IDs for a nested post record', () => {
  const conflicting = { id: '8900000000000000018', ...detailRow };
  expect(() => run(13, { post_urls: [postId], sourceData: { posts: [conflicting] } }))
    .toThrow(expect.objectContaining({ code: 'INVALID_SOURCE_DATA' }));
});

test('Actor 13 rejects a conflicting explicit ID even when the wrapper repeats the nested URL', () => {
  const conflicting = { id: '8900000000000000018', url: postUrl, ...detailRow };
  expect(() => run(13, { post_urls: [postId], sourceData: { posts: [conflicting] } }))
    .toThrow(expect.objectContaining({ code: 'INVALID_SOURCE_DATA' }));
});

test('Actor 10 maps supplied date and type aliases without replacing source stats or attribution', () => {
  const { posted_at, post_type, ...post } = richPost;
  expect(run(10, { usernames: [profile, 'missing-fixture'], sourceData: { posts: [
    { ...post, created_at: posted_at.date, type: post_type },
  ] } })).toMatchObject([
    { username: profile, posts: [{ posted_at: posted_at.date, post_type, stats: richPost.stats }] },
    { username: 'missing-fixture', posts: [] },
  ]);
});

test.each([18, 19])('Actor %s emits supplied created_at when its comment uses that date alias', (number) => {
  const input = { usernames: [profile], postIds: [postId], sourceData: { comments: [{ comment_id: '933',
    post_id: postId, created_at: postedAt, author, text: 'Fixture comment' }] } };
  const { usernames, postIds, sourceData } = input;
  const rows = run(number, number === 18 ? { usernames, sourceData } : { postIds, sourceData });
  const expected = { posted_at: postedAt, text: 'Fixture comment' };
  expect(rows).toMatchObject(number === 18 ? [{ comments: [expected] }] : [expected]);
});

test('Actor 17 reports a supplied scoped URL from a nested post for an ID selector', () => {
  const input = { post_urls: [postId], sourceData: { reactions: [{ reaction_type: 'LIKE', reactor: author,
    post: { id: postId, url: postUrl } }] } };
  expect(run(17, input)).toMatchObject([{ _metadata: { post_input: postId, post_url: postUrl } }]);
});

test('Actor 10 emits a usable local continuation for Actor 09 when the supplied corpus has another page', () => {
  const [row] = run(10, batchCursorInput);
  expect(row).toMatchObject({ username: profile, metadata: { pagination_token: expect.stringMatching(/^v1\./) } });
  const cursor = (row?.['metadata'] as Row)['pagination_token'];
  expect(run(9, { username: profile, limit: 1, page_number: 2, pagination_token: cursor,
    sourceData: batchCursorInput['sourceData'] })).toMatchObject([{
    data: { pagination_token: null, posts: [{ urn: '8900000000000000013', text: 'A previous post by the same author' }] },
  }]);
});

test('Actor 09 orders an explicit millisecond source date and retains scalar and null fields', () => {
  const input = { username: profile, sourceData: { posts: [
    { id: postId, author, posted_at: null, created_at: '2026-04-04T00:00:00Z', post_type: null, type: 'video' },
    { id: '8900000000000000019', author, posted_at: postedAt.timestamp },
    { id: '8900000000000000020', author, posted_at: 'yesterday' },
  ] } };
  expect(run(9, input)).toMatchObject([{ data: { posts: [
    { urn: '8900000000000000019', posted_at: postedAt.timestamp },
    { urn: postId, posted_at: null, post_type: null },
    { urn: '8900000000000000020', posted_at: 'yesterday' },
  ] } }]);
});

test('Actor 17 omits a supplied URL that belongs to a different post', () => {
  const input = { post_urls: [postId], sourceData: { reactions: [{ reaction_type: 'LIKE',
    post_id: postId, post_url: postUrl.replace(postId, '8900000000000000099') }] } };
  const [row] = run(17, input);
  expect(row?.['_metadata']).toEqual({ post_input: postId, page_number: 1, reaction_type: 'ALL' });
});

test('Actors 02 and 05 preserve rich optional data and keep batch attribution', () => {
  expect(run(2, deepContractInputs[2]!)).toMatchObject([{
    basic_info: { industries: ['Research'], description: 'Testing café' },
    locations: { headquarters: { city: 'Tokyo', country: 'Japan', state: 'Tokyo' } },
    stats: { employee_count: 0, follower_count: 19 },
  }]);
  expect(run(5, deepContractInputs[5]!)).toMatchObject([{
    results: { [profile]: { basic_info: { location: { full: 'Tokyo, Japan' } },
      experience: [{ duration: '2 years' }], education: [{ degree: 'BSc' }] } },
    totalProcessed: 1, totalFailed: 0,
  }]);
});
