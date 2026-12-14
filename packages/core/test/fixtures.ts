import type { Collection, Row } from '../src/contracts.ts';

export function richProfileBatchFixture() {
  const profiles = Array.from({ length: 1000 }, (_, index) => ({
    basic_info: { public_identifier: `syn-p0-boundary-${index}`, about: 'x'.repeat(9000) },
  }));
  return { usernames: profiles.map(profile => profile.basic_info.public_identifier), sourceData: { profiles } };
}

const profileUrl = 'https://www.linkedin.com/in/example-fixture-member/';
const companyUrl = 'https://www.linkedin.com/company/example-fixture-company/';
const postId = '7000000000000000001';
const profile: Row = {
  basic_info: { public_identifier: 'example-fixture-member', profile_url: profileUrl, first_name: 'Example', last_name: 'Fixture' },
  experience: [{ title: 'Engineer', company: 'Example Fixture Company' }],
};
const company: Row = { basic_info: { name: 'Example Fixture Company', linkedin_url: companyUrl } };
const member: Row = { username: 'example-fixture-member', profile_url: profileUrl, name: 'Example Fixture' };
const post: Row = {
  id: postId, text: 'Fixture article', company_url: companyUrl, author: member, posted_at: '2026-12-01T00:00:00Z',
};
const job: Row = {
  job_id: '70000001', title: 'Fixture Engineer', description: 'Maintain an example system', location: 'Test City',
};
const reaction: Row = { post_id: postId, reaction_type: 'LIKE', reactor: member };
const comment: Row = { post_id: postId, comment_id: '7000000000000000002', text: 'Example comment', author: member };
const reshare: Row = { original_post_id: postId, reshare_id: '7000000000000000003', reposter: member };

function payload(collection: Collection, record: Row, input: Row): Row {
  return { ...input, sourceData: { [collection]: [record] } };
}

export const smokeFixtures: Record<number, Row> = {
  1: payload('profiles', profile, { username: profileUrl }),
  2: payload('companies', company, { identifier: [companyUrl] }),
  3: payload('profiles', profile, { firstname: 'Example' }),
  4: payload('companies', company, { keyword: 'Fixture' }),
  5: payload('profiles', profile, { usernames: [profileUrl] }),
  6: payload('profiles', profile, { usernames: [profileUrl] }),
  7: payload('employees', { ...member, company_url: companyUrl, job_title: 'Engineer' }, { identifier: companyUrl }),
  8: payload('posts', post, { company_names: [companyUrl] }),
  9: payload('posts', post, { username: profileUrl }),
  10: payload('posts', post, { usernames: [profileUrl] }),
  11: payload('posts', post, { keyword: 'Fixture' }),
  12: payload('posts', post, { company_name: companyUrl }),
  13: payload('posts', post, { post_urls: [postId] }),
  14: payload('jobs', job, { keywords: 'Engineer', location: 'Test City' }),
  15: payload('jobs', job, { job_id: ['70000001'] }),
  16: payload('reactions', reaction, { usernames: [profileUrl] }),
  17: payload('reactions', reaction, { post_urls: [postId] }),
  18: payload('comments', comment, { usernames: [profileUrl] }),
  19: payload('comments', comment, { postIds: [postId] }),
  20: payload('reshares', reshare, { post_urls: [postId] }),
};

export const expectedField: Record<number, string> = {
  1: 'basic_info', 2: 'basic_info', 3: 'first_name', 4: 'name', 5: 'results',
  6: 'basic_info', 7: 'job_title', 8: 'posts', 9: 'data', 10: 'posts',
  11: 'text', 12: 'text', 13: 'post', 14: 'results', 15: 'job_info',
  16: 'reactions', 17: 'reactor', 18: 'comments', 19: 'comment_id', 20: 'reshare_id',
};
