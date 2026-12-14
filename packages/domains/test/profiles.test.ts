import { describe, expect, it } from 'vitest';
import { profileBatch, profileDetail, profileFullSections, profileSearch } from '../src/profiles.ts';

const frame = {
    basic_info: {
        public_identifier: 'sample-person',
        urn: 'urn:li:fsd_profile:ACoAAAExample01',
        profile_url: 'https://www.linkedin.com/in/sample-person/',
        first_name: 'Sam',
        last_name: 'Example',
        location: { city: 'Berlin', country: 'Germany' },
        headline: 'Research lead',
        is_premium: false,
        follower_count: 0,
        about: null,
        email: 'person@example.test',
        privateSession: 'do not copy',
    },
    experience: [{ title: 'Researcher', is_current: false }, { title: 'Research lead', is_current: true, cookie: 'do not copy' }],
    education: [],
    projects: null,
    localized: { 'de-DE': { headline: 'Forschungsleitung', firstName: 'Samuel' } },
    skills: [{ name: 'Research', endorsement_count: 0, collaborator_email: 'other@example.test' }],
    recommendations: [{ text: 'Sample recommendation', password: 'do not copy' }],
    honors: [{ title: 'Sample honor' }],
};

describe('profile detail', () => {
    it('resolves LinkedIn URLs and URNs and preserves observed section types', () => {
        const detail = profileDetail({
            username: 'https://de.linkedin.com/in/Sample-Person/?trk=sample',
        }, { profiles: [frame] });
        expect(profileDetail({ username: 'ACoAAAExample01' }, { profiles: [frame] })).toEqual(detail);
        expect(detail).toMatchObject([{
            basic_info: { is_premium: false, follower_count: 0, about: null },
            education: [],
            projects: null,
            experience: [{ is_current: false }, { title: 'Research lead' }],
        }]);
        expect(detail[0]).not.toHaveProperty('languages');
        expect(detail[0]).not.toHaveProperty('skills');
        expect(detail[0]).not.toHaveProperty('basic_info.email');
        expect(JSON.stringify(detail)).not.toMatch(/do not copy|example.test/);
    });

    it('requires both the request and source permission to expose a supplied email', () => {
        expect(profileDetail({ username: 'sample-person', includeEmail: true }, { profiles: [frame] })[0])
            .not.toHaveProperty('basic_info.email');
        expect(profileDetail({ username: 'sample-person', includeEmail: true }, {
            profiles: [{ ...frame, email_authorized: true }],
        })[0]).toHaveProperty('basic_info.email', 'person@example.test');
    });

    it('distinguishes missing records, missing source and malformed identifiers', () => {
        expect(() => profileDetail({ username: 'sample-person' }, { profiles: [] }))
            .toThrow(expect.objectContaining({ code: 'RECORD_NOT_FOUND' }));
        expect(() => profileDetail({ username: 'sample-person' }, {}))
            .toThrow(expect.objectContaining({ code: 'SOURCE_SCOPE_UNAVAILABLE' }));
        expect(() => profileDetail({ username: 'https://linkedin.com.example.test/in/sample-person/' }, { profiles: [frame] }))
            .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    });
});

describe('profile search', () => {
    it('combines name, geography and explicitly current title with a result cap', () => {
        const rows = profileSearch({
            firstname: 'Sam', lastname: 'Example', location: 'Berlin', current_job_title: 'research lead', max_profiles: 1,
        }, { profiles: [
            { ...frame, basic_info: { ...frame.basic_info, public_identifier: 'different', first_name: 'Samantha' } },
            frame,
        ] });
        expect(rows).toMatchObject([{ public_identifier: 'sample-person', current_job_title: 'Research lead' }]);
        expect(rows[0]).not.toHaveProperty('experience');
        expect(profileSearch({ current_job_title: 'Researcher' }, { profiles: [frame] })).toEqual([]);
    });

    it('requires a meaningful search filter', () => {
        expect(() => profileSearch({ firstname: '  ' }, { profiles: [] }))
            .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    });
});

describe('profile batch and full sections', () => {
    it('deduplicates alias lookups and reports missing members using the documented wrapper', () => {
        const first = 'https://www.linkedin.com/in/sample-person/?tracking=do-not-copy';
        expect(profileBatch({ usernames: [first, 'sample-person', 'ACoAAAExample01', 'absent'] }, { profiles: [frame] }))
            .toMatchObject([{ results: { 'sample-person': { basic_info: { first_name: 'Sam' } } },
                failedUsernames: ['absent'], totalProcessed: 1, totalFailed: 1 }]);
    });

    it('preserves source-localized fields and full sections, with per-item lookup errors', () => {
        const rows = profileFullSections({ usernames: ['sample-person', 'missing'], locale: 'de-DE' }, { profiles: [frame] });
        expect(rows).toMatchObject([
            { basic_info: { headline: 'Forschungsleitung', first_name: 'Samuel' },
                skills: [{ name: 'Research', endorsement_count: 0 }], honors: [{ title: 'Sample honor' }] },
            { requested_identifier: 'missing', error: { code: 'RECORD_NOT_FOUND' } },
        ]);
        expect(JSON.stringify(rows)).not.toMatch(/example\.test|password/);
        expect(() => profileFullSections({ usernames: ['sample-person'], locale: 'english' }, { profiles: [frame] }))
            .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    });
});
