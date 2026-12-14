import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { execute } from '@linkedin-actors/core';
import { profileKey } from '@linkedin-actors/core/profile-identifier';
import { definitions } from '../src/catalog.ts';
import { formFields, valueErrors } from '../../../Frontend/src/input.ts';
import type { Schema } from '../../../Frontend/src/input.ts';
import registry from '../../../audit/fixtures/registry.json' with { type: 'json' };

const detail = definitions.get('01-profile-detail')!;
const search = definitions.get('03-profile-search')!;
const batch = definitions.get('05-profile-batch')!;
const sections = definitions.get('06-profile-full-sections')!;
const urlOnly = { profile_url: 'linkedin.com/in/syn-audit.clara?trk=offline' };
const first = { basic_info: { public_identifier: 'syn-audit-01', first_name: 'José', last_name: 'García', fullname: 'José García',
  urn: 'urn:li:fsd_profile:ACwFixture001', location: { city: 'Pune', country: 'India', postal_code: '411001' } },
  experience: [{ title: 'Engineer', is_current: true }, { title: 'Board Member', duration: '2021 – Present' }] };
const second = { basic_info: { public_identifier: 'syn-audit-02', first_name: 'Sora', urn: 'urn:li:member:1234' } };
const conflicting = { basic_info: { ...second.basic_info, first_name: 'Conflicting' } };

test('FIXTURE-01 records all four owners’ controlled testing consent and keeps collection gated', () => {
  const fixtures = registry.tracks.authorized_real.profileIdentifiers;
  expect(fixtures).toHaveLength(4);
  expect(fixtures.map(record => record.authorizationStatus)).toEqual(['AUTHORIZED_CONTROLLED_BENCHMARK', ...Array(3).fill('AUTHORIZED_CONTROLLED_TESTING')]);
  for (const record of fixtures) {
    expect(record.ownerTestingConsentConfirmed).toBe(true);
    const pathname = new URL(record.url).pathname;
    expect(pathname.split('/')[2]).toBe(record.slug);
    expect(profileKey(record.url)).toBe(profileKey(record.slug));
    expect(() => execute(detail, { username: record.url })).toThrow(expect.objectContaining({ code: 'LIVE_SOURCE_BLOCKED' }));
  }
  expect(registry.tracks.live_verified).toMatchObject({ status: 'BLOCKED', records: [] });
  expect(registry.tracks.authorized_real.liveCollectionEnabled).toBe(false);
  expect(registry.tracks.authorized_real.companyIdentifiers[0]).toMatchObject({ pageAdministrator: 'UNVERIFIED', employeeDataAuthorization: 'PENDING' });
  expect(registry.tracks.authorized_real.postIdentifiers[0]).toMatchObject({ apiIdentity: 'UNVERIFIED', participantDataAuthorization: 'PENDING' });
  expect(registry.tracks.authorized_real.jobIdentifiers[0]).toMatchObject({ employerDataAuthorization: 'PENDING' });
});

test('PROFILE-01 dotted and encoded slugs select a supplied record and emit normalized identity', () => {
  const url = 'https://m.linkedin.com/in/syn-audit%2Eclara/?trk=offline';
  expect(valueErrors(formFields(detail.inputSchema as Schema)[0]!, [url])).toEqual([]);
  for (const username of [url, 'syn-audit.clara', 'SYN-AUDIT.CLARA']) {
    expect(execute(detail, { username, sourceData: { profiles: [urlOnly] } }).rows[0]).toMatchObject({
      basic_info: { public_identifier: 'syn-audit.clara', profile_url: 'https://www.linkedin.com/in/syn-audit.clara/' },
    });
  }
  expect(execute(detail, { username: 'ACwFixture001', sourceData: { profiles: [first] } }).rows[0]).toHaveProperty('basic_info.first_name', 'José');
  expect(() => execute(detail, { username: 'syn-audit-missing', sourceData: { profiles: [first] } }))
    .toThrow(expect.objectContaining({ code: 'RECORD_NOT_FOUND' }));
});

test('PROFILE-02 conflicting source aliases fail only their own batch targets in either source order', () => {
  for (const profiles of [[first, second, conflicting, first], [conflicting, second, first, first]]) {
    const usernames = ['syn-audit-01', 'https://www.linkedin.com/in/syn-audit-01/', 'ACwFixture001', 'syn-audit-02', 'syn-audit-missing'];
    const { rows } = execute(batch, { usernames, sourceData: { profiles } });
    expect(rows[0]).toMatchObject({
      totalProcessed: 1, totalFailed: 2, failedUsernames: ['syn-audit-02', 'syn-audit-missing'],
      failedReasons: { 'syn-audit-02': 'AMBIGUOUS_IDENTIFIER', 'syn-audit-missing': 'RECORD_NOT_FOUND' },
      duplicateUsernames: { 'urn:li:member:ACwFixture001': 'syn-audit-01' },
      results: { 'syn-audit-01': { basic_info: { first_name: 'José' } } },
    });
    expect(execute(sections, { usernames, sourceData: { profiles } }).rows).toMatchObject([
      { basic_info: { first_name: 'José' } },
      { requested_identifier: 'syn-audit-02', error: { code: 'AMBIGUOUS_IDENTIFIER' } },
      { requested_identifier: 'syn-audit-missing', error: { code: 'RECORD_NOT_FOUND' } },
    ]);
    expect(() => execute(detail, { username: 'syn-audit-02', sourceData: { profiles } }))
      .toThrow(expect.objectContaining({ code: 'AMBIGUOUS_IDENTIFIER' }));
  }
});

test('PROFILE-03 search returns typed flat rows and matches accents, postal codes and secondary current roles', () => {
  const sourceData = { profiles: [first, { basic_info: { fullname: 'Clara Moreau', public_identifier: 'syn-clara.moreau' } }, first] };
  for (const filter of [{ firstname: 'Jose', lastname: 'Garcia' }, { location: '411001' }, { current_job_title: 'Board Member' }]) {
    const { rows } = execute(search, { ...filter, sourceData });
    expect(rows.map(row => row['public_identifier'])).toEqual(['syn-audit-01']);
    const properties = search.outputSchema['properties'] as Record<string, unknown>;
    expect(Object.keys(rows[0]!).every(key => Object.hasOwn(properties, key))).toBe(true);
  }
  expect(execute(search, { firstname: 'Clara', sourceData }).rows[0]).toHaveProperty('public_identifier', 'syn-clara.moreau');
  expect(execute(search, { location: 'Pune India', sourceData }).rows).toEqual([]);
  expect(() => execute(search, { firstname: '---', sourceData })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
});

test('PROFILE-04 supplied HTML maps explicit sections and handles mobile canonical, encoding and image fallback', () => {
  const sourceHtml = readFileSync(new URL('../../../actor01-profile/fixtures/profile.html', import.meta.url), 'utf8');
  expect(execute(detail, { username: 'example-user', sourceHtml }).rows[0]).toMatchObject({
    basic_info: { current_company: 'Example Technologies', location: { city: 'New Delhi', country: 'India' }, top_skills: ['Python', 'AsyncIO', 'PostgreSQL', 'Docker'] },
    experience: [{ title: 'Senior Software Engineer', start_date: { year: 2023, month: 3 } }, { title: 'Backend Developer' }],
    education: [{ degree: 'B.Tech', school: 'Example Institute of Technology' }],
    languages: [{ language: 'English' }, { language: 'Hindi' }], certifications: [{ issuer: 'Amazon Web Services' }],
  });
  const edge = '<meta property="og:url" content="https://m.linkedin.com/in/syn-jos%C3%A9/">' +
    '<meta property="profile:first_name" content="José"><meta property="og:image" content="https://example.test/photo.png">' +
    '<script type="application/ld+json">{"@type":"Person","image":"http://example.test/photo.png"}</script>';
  expect(execute(detail, { username: 'syn-josé', sourceHtml: edge }).rows[0]).toMatchObject({
    basic_info: { first_name: 'José', public_identifier: 'syn-josé', profile_picture_url: 'https://example.test/photo.png' },
  });
  expect(() => execute(detail, { username: 'syn-josé', sourceHtml: ' ' })).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_PROFILE_HTML' }));
});

test('PROFILE-05 nested denial takes precedence over broad email permission', () => {
  const profile = { email_authorized: true, basic_info: { public_identifier: 'syn-audit-email', email_authorized: false, email: ' fixture@example.test ' } };
  const run = () => execute(detail, { username: 'syn-audit-email', includeEmail: true, sourceData: { profiles: [profile] } }).rows[0];
  profile.basic_info.email = 'fixture@example.test';
  expect(run()).not.toHaveProperty('basic_info.email');
  profile.basic_info.email_authorized = true;
  profile.basic_info.email = ' fixture@example.test ';
  expect(run()).toHaveProperty('basic_info.email', 'fixture@example.test');
});
