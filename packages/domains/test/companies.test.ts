import { describe, expect, it } from 'vitest';
import { companyDetail, companyEmployees, companySearch } from '../src/companies.ts';

const alpha = {
    basic_info: {
        company_id: '701', name: 'Alpha Research', public_identifier: 'alpha-research',
        linkedin_url: 'https://www.linkedin.com/company/alpha-research/', description: 'Applied robotics laboratory',
    },
    stats: { employee_count: 200, follower_count: 0 },
    locations: { headquarters: { location_id: '400', city: 'Bern', country: 'Switzerland' } },
    industry_ids: ['9'],
};
const beta = {
    name: 'Beta Research', company_id: 702, public_identifier: 'beta-research', description: 'Consumer robotics products',
    employee_count: 99, location_ids: ['400'], industry_ids: ['9'],
};

describe('company detail', () => {
    it('accepts company names, IDs, URNs and LinkedIn URLs in a bounded batch and deduplicates', () => {
        const rows = companyDetail({
            identifier: ['https://www.linkedin.com/company/alpha-research/?trk=tracking', '701', 'urn:li:organization:701',
                'Alpha Research', 'missing'],
        }, { companies: [alpha, beta] });
        expect(rows).toEqual([{
            basic_info: alpha.basic_info,
            stats: alpha.stats,
            locations: alpha.locations,
        }, { requested_identifier: 'missing', error: { code: 'RECORD_NOT_FOUND' } }]);
    });

    it('rejects ambiguous company names and malformed LinkedIn URLs', () => {
        expect(() => companyDetail({ identifier: ['Alpha Research'] }, {
            companies: [alpha, { ...beta, name: 'Alpha Research' }],
        })).toThrow(expect.objectContaining({ code: 'AMBIGUOUS_IDENTIFIER' }));
        expect(() => companyDetail({ identifier: ['https://www.linkedin.com/in/sample-person/'] }, { companies: [] }))
            .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    });

    it('accepts company tab subpaths like /home/ and /about/ in detail and employee lookups', () => {
        expect(companyDetail({
            identifier: ['https://www.linkedin.com/company/alpha-research/home/', 'https://www.linkedin.com/company/beta-research/about/'],
        }, { companies: [alpha, beta] })).toMatchObject([
            { basic_info: { public_identifier: 'alpha-research' } },
            { basic_info: { public_identifier: 'beta-research' } },
        ]);
        expect(companyEmployees({ identifier: 'https://www.linkedin.com/company/alpha-research/home/' }, {
            companies: [alpha],
            employees: [{ company_id: '701', public_identifier: 'sample-ceo', title: 'CEO' }],
        })).toEqual([{ company_id: '701', public_identifier: 'sample-ceo', job_title: 'CEO' }]);
    });
});

describe('company search', () => {
    it('filters by keyword, location, industry and size and pages deterministically', () => {
        const request = { keyword: 'robotics', location_ids: '400', industry_ids: '9', company_sizes: ['51-200 employees'], limit: 1 };
        const companies = [alpha, { ...alpha }, beta, { ...beta, company_id: '703', industry_ids: ['8'] }];
        expect(companySearch(request, { companies })).toMatchObject([{ company_id: '701', follower_count: 0 }]);
        expect(companySearch({ ...request, page_number: 2 }, { companies })).toMatchObject([{ company_id: 702 }]);
        expect(companySearch({ ...request, page_number: 3 }, { companies })).toEqual([]);
    });

    it('uses explicit size labels and declines unknown source classifications', () => {
        expect(companySearch({ keyword: 'robotics', company_sizes: ['11-50 employees'] }, {
            companies: [alpha, { ...beta, employee_count: null, company_size: '11-50 employees' }],
        })).toMatchObject([{ company_id: 702, employee_count: null }]);
        expect(() => companySearch({ keyword: 'robotics', location_ids: 'Europe' }, { companies: [] }))
            .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    });
});

describe('company employees', () => {
    const employees = [
        { company_id: '701', public_identifier: 'sample-ceo', title: 'CEO', email: 'private@example.test' },
        { company_id: '701', public_identifier: 'sample-cto', title: 'CTO' },
        { company_id: '701', public_identifier: 'sample-intern', title: 'CTO intern' },
        { company_id: '702', public_identifier: 'sample-other', title: 'CEO' },
        { company_id: '701', public_identifier: 'sample-retired', title: 'CEO', is_current: false },
        { company_id: '701', profile: { basic_info: { public_identifier: 'sample-vp' } }, position: { title: 'VP of Engineering' } },
    ];

    it('restricts results to a consented roster and applies Boolean title predicates and caps', () => {
        const input = { identifier: 'https://linkedin.com/company/alpha-research/', job_title: '(CEO OR CTO) -intern', max_employees: 2 };
        const rows = companyEmployees(input, { companies: [alpha, beta], employees });
        expect(rows).toEqual([{ company_id: '701', job_title: 'CEO', public_identifier: 'sample-ceo' },
            { company_id: '701', job_title: 'CTO', public_identifier: 'sample-cto' }]);
        expect(companyEmployees({ ...input, max_employees: 1 }, { companies: [alpha], employees })).toHaveLength(1);
        expect(companyEmployees({ identifier: '701', job_title: '"VP of Engineering"' }, { employees }))
            .toMatchObject([{ public_identifier: 'sample-vp', job_title: 'VP of Engineering' }]);
    });

    it('rejects malformed filters and distinguishes an empty roster from unavailable data', () => {
        expect(() => companyEmployees({ identifier: '701', job_title: '(CEO OR' }, { employees }))
            .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
        expect(() => companyEmployees({ identifier: '701' }, { companies: [alpha] }))
            .toThrow(expect.objectContaining({ code: 'SOURCE_SCOPE_UNAVAILABLE' }));
        expect(companyEmployees({ identifier: '701' }, { employees: [] })).toEqual([]);
    });
});
