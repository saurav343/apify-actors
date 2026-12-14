import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SourceData } from '@linkedin-actors/core';
import { jobDetail, jobSearch } from '../src/jobs.ts';

const jobs: NonNullable<SourceData['jobs']> = [
    { job_id: '100', title: 'Senior Data Engineer', company: 'Sample employer', company_id: '95',
        location: 'Boston, MA', location_id: '50', workplace_type: 'remote', experience_level: 'Mid-Senior level',
        posted_at: '2026-12-04T09:00:00Z', applicants_count: 4, is_easy_apply: true },
    { job_id: '101', title: 'Data Engineer', company_id: '95', location: 'Boston, MA', location_id: '50',
        workplace_type: 'remote', experience_level: 'mid_senior', posted_at: '2026-12-08T09:00:00Z', applicants_count: 1,
        is_easy_apply: true },
    { job_id: '102', title: 'Data Center Engineer', company_id: '95', location: 'Boston',
        workplace_type: 'on-site', posted_at: '2026-12-08T00:00:00Z', applicants_count: 3, is_easy_apply: true },
    { job_id: '103', title: 'Data Engineer', company_id: '96', location: 'London, UK', location_id: '60',
        workplace_type: 'remote', posted_at: '2026-12-08T00:00:00Z', is_easy_apply: true },
    { job_id: '104', title: 'Data Engineer', company_id: '95', location: 'Boston, MA', location_id: '50',
        workplace_type: 'remote', experience_level: 'mid_senior', posted_at: '2026-12-08T00:00:00Z',
        applicants_count: 10, is_easy_apply: true },
];

afterEach(() => vi.useRealTimers());

describe('Actor 14 authorized jobs search', () => {
    it('combines all filters, sorts before slicing and keeps the authorized match count', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-10T00:00:00Z'));
        const input = { keywords: 'data engineer', company_id: '95', location: '50', remote: 'remote',
            experienceLevel: 'mid_senior', date_posted: 'week', easy_apply: 'true', under_10_applicants: 'true',
            limit: 1, sort: 'recent' };
        const source = { jobs: [...jobs, { ...jobs[0] }] };
        expect(jobSearch(input, source)).toMatchObject([{
            status: 'success', jobsFound: 2, searchParams: { location_id: '50' }, results: [{ job_id: '101' }],
        }]);
        expect(jobSearch({ ...input, page_number: 2 }, source)).toMatchObject([{
            jobsFound: 2, results: [{ job_id: '100' }],
        }]);
        expect(jobSearch({ ...input, page_number: 3 }, source)).toMatchObject([{ jobsFound: 2, results: [] }]);
    });

    it('keeps an empty corpus distinct from a missing collection', () => {
        expect(jobSearch({}, { jobs: [] })).toMatchObject([{ jobsFound: 0, results: [] }]);
        expect(() => jobSearch({}, {})).toThrow(/no jobs collection/);
        expect(() => jobSearch({ page_number: 0 }, { jobs: [] })).toThrow(/page_number/);
    });

    it('keeps null and false source values and does not infer remote permission', () => {
        const fixture = { title: 'Engineer', company: null, is_easy_apply: false, job_info: { is_remote_allowed: false } };
        const output = jobSearch({}, { jobs: [fixture] });
        expect(output[0]?.['results']).toEqual([{ company: null, job_title: 'Engineer', is_easy_apply: false }]);
        expect(jobSearch({ remote: 'remote' }, { jobs: [fixture] })[0]?.['results']).toEqual([]);
    });
});

describe('Actor 15 authorized job details', () => {
    it('normalizes explicit job URLs, preserves request order and returns only supplied sections', () => {
        const longId = '8700000000000000001';
        const address = `https://www.linkedin.com/jobs/view/data-engineer-${longId}/?trackingId=sample`;
        const result = jobDetail({ job_id: [address, '100', '999', longId] }, { jobs: [
            { job_id: '100', title: 'Data Engineer', description: 'Role description', company_name: 'Sample employer',
                company_description: 'Employer description', is_easy_apply: false },
            { job_info: { job_url: address, title: 'Engineer', description: null },
                salary_info: { min_salary: 0, currency_code: 'USD' }, company_info: null },
        ] });
        expect(result).toEqual([
            { job_id: longId, job_input: address, job_info: { title: 'Engineer', description: null, job_url: address },
                salary_info: { min_salary: 0, currency_code: 'USD' }, company_info: null },
            { job_id: '100', job_input: '100', job_info: { title: 'Data Engineer', description: 'Role description' },
                company_info: { name: 'Sample employer', description: 'Employer description' }, apply_details: { is_easy_apply: false } },
        ]);
    });

    it('rejects foreign URL hosts and an oversized detail batch', () => {
        expect(() => jobDetail({ job_id: ['https://linkedin.com.example.test/jobs/view/100/'] }, { jobs: [] })).toThrow(/invalid identifier/);
        expect(() => jobDetail({ job_id: Array.from({ length: 101 }, (_, index) => String(index + 1)) }, { jobs: [] })).toThrow(/1 to 100/);
    });
});
