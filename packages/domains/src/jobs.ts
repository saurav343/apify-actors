import { ActorError, records, type Handler, type Row } from '@linkedin-actors/core';
import {
    descending, field, integerInput, linkedInUrl, lookupText, object, option, page,
    positiveId, selectFields, targets, text, timestamp,
} from './source-records.ts';

const searchableFields = {
    company: ['company_name'],
    company_url: ['companyUrl'],
    job_title: ['title'],
    job_url: ['jobUrl', 'url'],
    location: ['job_location'],
    remote: ['workplace_type', 'workplaceType'],
    posted_at: ['postedAt'],
    job_type: ['employment_status', 'employment_type'],
    is_easy_apply: ['easy_apply', 'isEasyApply'],
};

const detailFields = {
    job_info: {
        title: ['job_title'], description: ['job_description'], location: ['job_location'],
        employment_status: ['job_type', 'employment_type'], experience_level: ['experienceLevel'],
        is_remote_allowed: ['isRemoteAllowed'], job_url: ['jobUrl', 'url'], posted_at: ['postedAt'],
        workplace_type: ['remote', 'workplaceType'],
    },
    company_info: {
        name: ['company', 'company_name'], description: ['company_description'],
        staff_count: ['employee_count'], industries: ['company_industries'], logo_url: ['company_logo_url'],
        company_url: ['companyUrl'], company_id: ['companyId'],
    },
    salary_info: {
        min_salary: ['minSalary'], max_salary: ['maxSalary'], currency_code: ['currency'],
        pay_period: ['salary_period'],
    },
    apply_details: {
        total_applies: ['applications'], total_views: ['views'], is_easy_apply: ['easy_apply', 'isEasyApply'],
        apply_url: ['application_url', 'applicationUrl'],
    },
};

export function jobIdentifier(value: unknown): string | undefined {
    const id = positiveId(value);
    if (id) return id;
    const address = text(value);
    const url = address && linkedInUrl(address);
    const segment = url ? /^\/jobs\/view\/([^/]+)\/?$/.exec(url.pathname)?.[1] : undefined;
    return segment ? /(?:^|-)([1-9]\d*)$/.exec(segment)?.[1] : undefined;
}

function jobId(row: Row): string | undefined {
    const info = object(field(row, 'job_info'));
    const candidates = [row, info];
    for (const candidate of candidates) {
        if (!candidate) continue;
        for (const key of ['job_id', 'jobId', 'id', 'job_url', 'jobUrl', 'url']) {
            const id = jobIdentifier(candidate[key]);
            if (id) return id;
        }
    }
    return undefined;
}

function textInput(value: unknown, name: string): string | undefined {
    if (value === undefined || typeof value === 'string') return text(value);
    throw new ActorError('INVALID_INPUT', `${name} must be a string`);
}

function mergedJob(row: Row): Row {
    const info = object(field(row, 'job_info'));
    const company = object(field(row, 'company_info'));
    const application = object(field(row, 'apply_details'));
    return {
        ...row, ...info,
        company: preferred(field(row, 'company', 'company_name'), company && field(company, 'name')),
        company_url: preferred(field(row, 'company_url', 'companyUrl'), company && field(company, 'company_url', 'companyUrl', 'url')),
        company_id: preferred(field(row, 'company_id', 'companyId'), company && field(company, 'company_id', 'companyId', 'id')),
        is_easy_apply: preferred(field(row, 'is_easy_apply', 'easy_apply', 'isEasyApply'),
            application && field(application, 'is_easy_apply', 'easy_apply', 'isEasyApply')),
        applicants_count: preferred(field(row, 'applicants_count', 'applicant_count', 'applicantsCount'),
            application && field(application, 'applicants_count', 'applicant_count', 'applicantsCount')),
    };
}

function preferred(value: unknown, alternate: unknown): unknown {
    return value === undefined ? alternate : value;
}

function label(value: unknown): string | undefined {
    return lookupText(value)?.replace(/[ _-]+/g, '');
}

function experience(value: unknown): string | undefined {
    return label(value)?.replace(/level$/, '');
}

function locationMatches(job: Row, expected: string): boolean {
    if (expected === 'worldwide') return true;
    if (/^\d+$/.test(expected)) return positiveId(field(job, 'location_id', 'geo_id', 'locationId')) === expected;
    const local = lookupText(field(job, 'location', 'job_location'));
    const country = lookupText(field(job, 'country', 'country_name'));
    const city = lookupText(field(job, 'city'));
    return expected === local || expected === country || expected === city ||
        (local?.split(/[,·]/).some((part) => expected === part.trim()) ?? false);
}

function isUnderTen(value: unknown): boolean {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 10;
}

const dateWindows = { day: 1, week: 7, month: 30 } as const;

export const jobSearch: Handler = (input, source) => {
    const keywords = textInput(input['keywords'], 'keywords');
    const tokens = [...new Set(lookupText(keywords)?.split(/\s+/) ?? [])];
    const location = textInput(input['location'], 'location') ?? 'Worldwide';
    const searchLocation = lookupText(location) ?? 'worldwide';
    const company = textInput(input['company_id'], 'company_id');
    if (company && !positiveId(company)) throw new ActorError('INVALID_INPUT', 'company_id must be a numeric LinkedIn company ID');
    const workplace = option(input['remote'], 'remote', ['onsite', 'remote', 'hybrid'] as const);
    const level = option(input['experienceLevel'], 'experienceLevel', ['internship', 'entry', 'associate', 'mid_senior', 'director', 'executive'] as const);
    const easy = option(input['easy_apply'], 'easy_apply', ['true', 'false'] as const);
    const underTen = option(input['under_10_applicants'], 'under_10_applicants', ['true', 'false'] as const);
    const order = option(input['sort'], 'sort', ['relevant', 'recent'] as const) ?? 'relevant';
    const dateRange = option(input['date_posted'], 'date_posted', ['day', 'week', 'month'] as const);
    const now = Date.now();
    const earliest = dateRange ? now - dateWindows[dateRange] * 86_400_000 : undefined;
    const limit = integerInput(input['limit'], 'limit', 100, 100);
    const number = integerInput(input['page_number'], 'page_number', 1);

    const included = new Set<string>();
    const candidates = [];
    for (const row of records(source, 'jobs')) {
        const job = mergedJob(row);
        const title = lookupText(field(job, 'job_title', 'title')) ?? '';
        const description = lookupText(field(job, 'description', 'job_description')) ?? '';
        const companyName = lookupText(field(job, 'company', 'company_name')) ?? '';
        const haystack = `${title} ${description} ${companyName}`;
        if (tokens.some((token) => !haystack.includes(token))) continue;
        if (company && positiveId(field(job, 'company_id')) !== company) continue;
        if (!locationMatches(job, searchLocation)) continue;
        if (workplace && label(field(job, 'remote', 'workplace_type', 'workplaceType')) !== label(workplace)) continue;
        if (level && experience(field(job, 'experience_level', 'experienceLevel')) !== experience(level)) continue;
        const easyApply = field(job, 'is_easy_apply');
        if (easy === 'true' && easyApply !== true && easyApply !== 'true') continue;
        if (underTen === 'true' && !isUnderTen(field(job, 'applicants_count'))) continue;
        const posted = timestamp(field(job, 'posted_at', 'postedAt'));
        if (earliest !== undefined && (posted === undefined || posted < earliest || posted > now)) continue;
        const key = jobId(row);
        if (key && included.has(key)) continue;
        if (key) included.add(key);
        const relevance = tokens.reduce((sum, token) => sum + (title.includes(token) ? 2 : 0) + (companyName.includes(token) ? 1 : 0), 0);
        candidates.push({
            result: { ...selectFields(job, searchableFields), ...(key ? { job_id: key } : {}) },
            posted,
            relevance,
        });
    }

    candidates.sort((left, right) => (order === 'relevant' ? right.relevance - left.relevance : 0) || descending(left.posted, right.posted));
    return [{
        status: 'success',
        jobsFound: candidates.length,
        searchParams: {
            keywords: keywords ?? '', location, page_number: number, limit, sort: order,
            ...(/^\d+$/.test(location) ? { location_id: location } : {}),
            ...(company ? { company_id: company } : {}),
            ...(workplace ? { remote: workplace } : {}),
            ...(level ? { experienceLevel: level } : {}),
            ...(dateRange ? { date_posted: dateRange } : {}),
            ...(easy ? { easy_apply: easy } : {}), ...(underTen ? { under_10_applicants: underTen } : {}),
        },
        results: page(candidates, number, limit).map(({ result }) => result),
    }];
};

export const jobDetail: Handler = (input, source) => {
    const requested = targets(input['job_id'], 'job_id', 100, jobIdentifier);
    const available = new Map<string, Row>();
    for (const row of records(source, 'jobs')) {
        const id = jobId(row);
        if (id && !available.has(id)) available.set(id, row);
    }

    return requested.flatMap(({ id, submitted }) => {
        const row = available.get(id);
        if (!row) return [];
        const result: Row = { job_id: id, job_input: submitted };
        for (const [section, schema] of Object.entries(detailFields)) {
            const supplied = field(row, section);
            if (supplied === null) {
                result[section] = null;
                continue;
            }

            const nested = object(supplied);
            // The generic top-level description describes the job, not its employer.
            const companyFields = section === 'company_info' && !nested ? { ...row, description: row['company_description'] } : row;
            const selected = selectFields(nested ?? companyFields, schema);
            if (nested || Object.keys(selected).length) result[section] = selected;
        }
        return [result];
    });
};
