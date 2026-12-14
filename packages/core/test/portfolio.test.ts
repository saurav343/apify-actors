import { describe, expect, test } from 'vitest';
import { loadManifest } from '../../../scripts/portfolio.ts';
import { ActorError, execute } from '../src/index.ts';
import type { ActorDefinition } from '../src/index.ts';
import { expectedField, smokeFixtures } from './fixtures.ts';

const definitions = import.meta.glob<{ definition: ActorDefinition }>('../../../actors/*/actor.ts', { eager: true });

for (const actor of loadManifest().actors) {
  const entry = definitions[`../../../${actor.implementationPath}/actor.ts`];
  const input = smokeFixtures[actor.number];
  if (!entry || !input) throw new Error(`Missing integration case for ${actor.number}`);
  const { definition } = entry;
  describe(definition.id, () => {
    test('processes a supplied authorized record through its Actor contract', () => {
      const output = execute(definition, input);
      expect(output.source).toBe('authorized_json');
      expect(output.rows).toHaveLength(1);
      expect(output.rows[0]).toHaveProperty(expectedField[actor.number]!);
    });

    test('fails closed with no acquisition source', () => {
      const selectors = { ...input };
      delete selectors['sourceData'];
      expect(() => execute(definition, selectors)).toThrow(ActorError);
      expect(() => execute(definition, selectors)).toThrow(expect.objectContaining({ code: 'LIVE_SOURCE_BLOCKED' }));
    });
  });
}

test('Actor 01 parses supplied HTML without a network lookup', () => {
  const definition = definitions['../../../actors/01-profile-detail/actor.ts']!.definition;
  const sourceHtml = '<link rel="canonical" href="https://www.linkedin.com/in/example-html-member/">' +
    '<script type="application/ld+json">{"@type":"Person","name":"Example HTML Member","jobTitle":"Engineer"}</script>';
  const output = execute(definition, { username: 'example-html-member', sourceHtml });
  expect(output.source).toBe('authorized_profile_html');
  expect(output.rows[0]?.['basic_info']).toMatchObject({ fullname: 'Example HTML Member', headline: 'Engineer' });
});

test('credential redaction preserves allowed pagination metadata', () => {
  const definition: ActorDefinition = {
    id: 'privacy-check',
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    handler: () => [{ apiKey: 'example', pagination_token: 'cursor', author: { sessionCookie: 'example', email: 'x@example.test', phone: '555' } }],
  };
  expect(execute(definition, { sourceData: { posts: [] } }).rows)
    .toEqual([{ pagination_token: 'cursor', author: {} }]);
});

test('rejects invalid numbers, foreign input properties and ambiguous profile sources', () => {
  const posts = definitions['../../../actors/09-profile-posts/actor.ts']!.definition;
  expect(() => execute(posts, { ...smokeFixtures[9], limit: 0 })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  expect(() => execute(posts, { ...smokeFixtures[9], cookie: 'example' })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  const profile = definitions['../../../actors/01-profile-detail/actor.ts']!.definition;
  expect(() => execute(profile, { ...smokeFixtures[1], sourceHtml: '<html></html>' }))
    .toThrow(expect.objectContaining({ code: 'AMBIGUOUS_SOURCE' }));
});

test('accepts company location objects and preserves numeric company identifiers in search', () => {
  const detail = definitions['../../../actors/02-company-detail/actor.ts']!.definition;
  const search = definitions['../../../actors/04-company-search/actor.ts']!.definition;
  const sourceData = { companies: [{
    basic_info: { name: 'Fixture Organization', company_id: 41 },
    locations: { headquarters: { city: 'Test City' }, offices: [{ city: 'Other City' }] },
  }] };
  expect(execute(detail, { identifier: ['41'], sourceData }).rows[0])
    .toMatchObject({ locations: { headquarters: { city: 'Test City' } } });
  expect(execute(search, { keyword: 'Fixture', sourceData }).rows[0])
    .toMatchObject({ name: 'Fixture Organization', company_id: 41 });
});

test('uses the company ID crosswalk for an authorized company employee lookup', () => {
  const definition = definitions['../../../actors/07-company-employees/actor.ts']!.definition;
  const company = 'https://www.linkedin.com/company/fixture-organization/';
  const result = execute(definition, {
    identifier: company,
    sourceData: {
      companies: [{ company_id: '41', linkedin_url: company }],
      employees: [{ company_id: '41', job_title: 'Engineer', profile_url: 'https://www.linkedin.com/in/fixture-member/' }],
    },
  });
  expect(result.rows[0]).toMatchObject({ job_title: 'Engineer' });
});

test('preserves an authorized comment timestamp and parent/reply attribution', () => {
  const definition = definitions['../../../actors/19-post-engagements/actor.ts']!.definition;
  const result = execute(definition, {
    postIds: ['12345'],
    sourceData: { comments: [{
      post_id: '12345', comment_id: '31', posted_at: '2025-03-02T00:00:00Z',
      replies: [{ comment_id: '32', posted_at: 1_740_873_600_000 }],
    }] },
  });
  expect(result.rows).toEqual([
    expect.objectContaining({ comment_id: '31', posted_at: '2025-03-02T00:00:00Z' }),
    expect.objectContaining({ comment_id: '32', parent_comment_id: '31', posted_at: 1_740_873_600_000 }),
  ]);
});
