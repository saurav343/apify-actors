import { ActorError, records, type Handler, type Row } from '@linkedin-actors/core';
import { profileKey } from '@linkedin-actors/core/profile-identifier';
import {
    assignAliases, companyKey, entityIndex, identifierLabel, includesWords, integerInput, keys, listInput, normalized,
    object, project, string, textInput, type Shape,
} from './profile-company-utils.ts';

export { companyKey };
export { companySlug } from './profile-company-utils.ts';

const locationFields = {
    location_id: 'scalar', city: 'string', state: 'string', country: 'string', country_code: 'string',
    postal_code: 'string', street_address: 'string', address: 'string',
} as const satisfies Shape;
const companyFields = {
    company_id: 'scalar', company_urn: 'string', public_identifier: 'string', linkedin_url: 'url',
    name: 'string', description: 'string', website: 'url', industries: ['string'], industry: 'string',
    specialties: ['string'], logo_url: 'url', cover_image_url: 'url', founded_year: 'scalar',
    company_size: 'string', company_type: 'string',
} as const satisfies Shape;
const statisticFields = { employee_count: 'number', follower_count: 'number' } as const satisfies Shape;
const funding = {
    funding_rounds: 'number', last_funding_type: 'string', last_funding_date: 'scalar',
    last_funding_amount: 'number', total_funding: 'number', currency: 'string',
} as const satisfies Shape;
const companyAliases = {
    company_id: ['companyId', 'id'], company_urn: ['companyUrn', 'urn'],
    linkedin_url: ['company_url', 'linkedinUrl', 'profile_url', 'url'],
    public_identifier: ['slug', 'publicIdentifier'],
    employee_count: ['employeeCount', 'employees_count'],
    follower_count: ['followerCount', 'followers_count'],
    company_size: ['companySize', 'size'],
} as const;
const identity = { company_id: 'scalar', company_urn: 'string', linkedin_url: 'url', public_identifier: 'string', name: 'string' } as const satisfies Shape;
const employeeFields = {
    first_name: 'string', last_name: 'string', fullname: 'string', headline: 'string',
    urn: 'string', profile_url: 'url', public_identifier: 'string', profile_picture_url: 'url',
    company_id: 'scalar', company_name: 'string', company_url: 'url', job_title: 'string',
    location: locationFields,
} as const satisfies Shape;
const rosterAliases = {
    first_name: ['firstName'], last_name: ['lastName'], fullname: ['full_name', 'fullName', 'name'],
    profile_url: ['profileUrl', 'linkedin_url', 'url'], public_identifier: ['username', 'slug'],
    urn: ['profile_urn', 'member_urn'], job_title: ['current_job_title', 'title', 'position'],
    company_id: ['companyId'], company_name: ['companyName'], company_url: ['companyUrl'],
} as const;

function companyInfo(company: Row): Row {
    return assignAliases({ ...company, ...object(company['basic_info']), ...object(company['stats']) }, companyAliases);
}

function organizationAliases(company: Row): string[] {
    const info = companyInfo(company);
    return keys([info['company_id'], info['company_urn'], info['linkedin_url'], info['public_identifier'], info['name']], companyKey);
}

function companyIdentifier(text: string): string {
    const key = companyKey(text);
    if (key === undefined) {
        throw new ActorError('INVALID_INPUT', 'A company identifier must be a LinkedIn /company/ URL, company name, ID, or supported organization URN.');
    }
    return key;
}

function locationInfo(company: Row): Row {
    const source = company['locations'];
    const nested = object(source);
    if (nested !== undefined) return nested;
    const out: Row = {};
    if (Array.isArray(source)) out['offices'] = source;
    if (Object.hasOwn(company, 'headquarters')) out['headquarters'] = company['headquarters'];
    return out;
}

const sizeRanges = {
    '1-10 employees': [1, 10], '11-50 employees': [11, 50], '51-200 employees': [51, 200],
    '201-500 employees': [201, 500], '501-1000 employees': [501, 1000], '1001-5000 employees': [1001, 5000],
    '5001-10,000 employees': [5001, 10000], '10,001+ employees': [10001, Infinity],
} as const;
type CompanySize = keyof typeof sizeRanges;

function sizeSelections(raw: unknown): CompanySize[] {
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || raw.length > Object.keys(sizeRanges).length) {
        throw new ActorError('INVALID_INPUT', 'company_sizes must be an array of documented employee-count ranges.');
    }
    return raw.map((value) => {
        if (typeof value !== 'string' || !Object.hasOwn(sizeRanges, value)) {
            throw new ActorError('INVALID_INPUT', 'company_sizes contains an unsupported employee-count range.');
        }
        return value as CompanySize;
    });
}

function numericIds(value: unknown, field: string): string[] {
    const text = textInput(value, field);
    if (!text) return [];
    const ids = text.split(',').map((id) => id.trim());
    if (ids.some((id) => !/^\d+$/u.test(id))) {
        throw new ActorError('INVALID_INPUT', `${field} must be a comma-separated list of numeric IDs.`);
    }
    return ids;
}

function suppliedIds(value: unknown): string[] {
    return (Array.isArray(value) ? value : [value]).flatMap((id) => {
        if (typeof id === 'number' && Number.isSafeInteger(id) && id >= 0) return [String(id)];
        if (typeof id === 'string') return id.split(',').map((part) => part.trim()).filter((part) => /^\d+$/u.test(part));
        return [];
    });
}

function overlap(required: string[], actual: string[]): boolean {
    return !required.length || required.some((id) => actual.includes(id));
}

const validSizes = (ranges: CompanySize[], row: Row): boolean => {
    if (!ranges.length) return true;
    if (ranges.some((size) => size === row['company_size'])) return true;
    const count = row['employee_count'];
    return typeof count === 'number' && Number.isSafeInteger(count) && ranges.some((size) => {
        const [minimum, maximum] = sizeRanges[size];
        return count >= minimum && count <= maximum;
    });
};

function displayCompany(company: Row): Row {
    const flat = companyInfo(company);
    const result: Row = {};
    const info = project(flat, companyFields);
    const stats = project(flat, statisticFields);
    const locations = project(locationInfo(company), { headquarters: locationFields, offices: [locationFields] });
    const optional = project(company, { funding });
    if (Object.keys(info).length) result['basic_info'] = info;
    if (Object.keys(stats).length) result['stats'] = stats;
    if (company['locations'] === null) result['locations'] = null;
    else if (Object.keys(locations).length) result['locations'] = locations;
    return { ...result, ...optional };
}

export const companyDetail: Handler = (input, source) => {
    const selection = new Set(listInput(input['identifier'], 'identifier', 1000).map(companyIdentifier));
    const lookup = entityIndex(records(source, 'companies'), organizationAliases);
    const result: Row[] = [];
    const companiesSeen = new Set<Row>();
    for (const key of selection) {
        const company = lookup(key);
        if (company === undefined) {
            result.push({ requested_identifier: identifierLabel(key), error: { code: 'RECORD_NOT_FOUND' } });
        } else if (!companiesSeen.has(company)) {
            companiesSeen.add(company);
            result.push(displayCompany(company));
        }
    }
    return result;
};

export const companySearch: Handler = (input, source) => {
    const keyword = textInput(input['keyword'], 'keyword', true);
    const page = integerInput(input['page_number'], 'page_number', 1, Math.floor(Number.MAX_SAFE_INTEGER / 50));
    const limit = integerInput(input['limit'], 'limit', 50, 50);
    const industries = numericIds(input['industry_ids'], 'industry_ids');
    const locations = numericIds(input['location_ids'], 'location_ids');
    const sizes = sizeSelections(input['company_sizes']);
    const start = (page - 1) * limit;
    const found: Row[] = [];
    const seen = new Set<string>();
    let matching = 0;
    for (const company of records(source, 'companies')) {
        const info = companyInfo(company);
        const location = locationInfo(company);
        const industry = Array.isArray(info['industries']) ? info['industries'] : [];
        const offices = Array.isArray(location['offices']) ? location['offices'] : [];
        const locationIds = [info['location_ids'], info['location_id'], object(location['headquarters'])?.['location_id'],
            ...offices.map((office) => object(office)?.['location_id'])].flatMap(suppliedIds);
        const industryIds = [info['industry_ids'], info['industry_id'], ...industry.map((entry) => object(entry)?.['id'])].flatMap(suppliedIds);
        const candidates = [info['name'], info['description'], info['industry'], ...industry.map((entry) => object(entry)?.['name'] ?? entry)];
        if (!candidates.some((text) => includesWords(text, keyword)) ||
            !overlap(industries, industryIds) || !overlap(locations, locationIds) || !validSizes(sizes, info)) continue;
        const [id] = organizationAliases(company);
        if (id === undefined || seen.has(id)) continue;
        seen.add(id);
        if (matching++ < start) continue;
        const items = project(info, { ...identity, description: 'string', industry: 'string', industries: ['string'],
            company_size: 'string', website: 'url', ...statisticFields });
        const headquarters = project(location, { headquarters: locationFields });
        found.push({ ...items, ...headquarters });
        if (found.length === limit) break;
    }
    return found;
};

type Matcher = (title: string) => boolean;
type TitleToken = { text: string; type: 'term' | 'phrase' | 'operator' };

function titleMatcher(query: string): Matcher {
    if (!query) return () => true;
    const tokenPattern = /\s*("([^"]+)"|[()\-]|[^\s()"\-]+(?:-[^\s()"\-]+)*)/uy;
    const tokens: TitleToken[] = [];
    while (tokenPattern.lastIndex < query.length) {
        const token = tokenPattern.exec(query);
        if (token?.[1] === undefined || tokens.length === 96) {
            throw new ActorError('INVALID_INPUT', 'job_title has an invalid or overly complex Boolean expression.');
        }
        const text = token[2] ?? token[1];
        const type = token[2] !== undefined ? 'phrase' : ['(', ')', '-', 'NOT', 'AND', 'OR'].includes(text) ? 'operator' : 'term';
        tokens.push({ text, type });
    }
    let index = 0;
    const syntaxError = () => new ActorError('INVALID_INPUT', 'job_title has an invalid Boolean expression.');
    const consume = (text: string) => {
        const token = tokens[index];
        if (token?.type !== 'operator' || token.text !== text) return false;
        index += 1;
        return true;
    };
    function atom(): Matcher {
        if (consume('-') || consume('NOT')) {
            const expression = atom();
            return (title) => !expression(title);
        }
        if (consume('(')) {
            const expression = alternative();
            if (!consume(')')) throw syntaxError();
            return expression;
        }
        const token = tokens[index++];
        if (!token || token.type === 'operator' || !token.text.trim()) throw syntaxError();
        return token.type === 'phrase'
            ? (title) => normalized(title) === normalized(token.text)
            : (title) => includesWords(title, token.text);
    }
    function conjunction(): Matcher {
        const operations = [atom()];
        while (index < tokens.length) {
            const token = tokens[index];
            if (token?.type === 'operator' && [')', 'OR'].includes(token.text)) break;
            consume('AND');
            operations.push(atom());
        }
        return (title) => operations.every((match) => match(title));
    }
    function alternative(): Matcher {
        const choices = [conjunction()];
        while (consume('OR')) choices.push(conjunction());
        return (title) => choices.some((match) => match(title));
    }
    const predicate = alternative();
    if (index !== tokens.length) throw syntaxError();
    return predicate;
}

export const companyEmployees: Handler = (input, source) => {
    const target = companyIdentifier(textInput(input['identifier'], 'identifier', true));
    const limit = integerInput(input['max_employees'], 'max_employees', 100, Number.MAX_SAFE_INTEGER);
    const title = textInput(input['job_title'], 'job_title');
    const matchTitle = titleMatcher(title);
    const employees = records(source, 'employees');
    const organization = source.companies && entityIndex(source.companies, organizationAliases)(target);
    const companyKeys = new Set(organization ? organizationAliases(organization) : [target]);
    const seen = new Set<string>();
    const matches: Row[] = [];
    for (const employee of employees) {
        const profile = object(employee['profile']);
        const info = assignAliases({ ...profile, ...object(profile?.['basic_info']), ...employee }, rosterAliases);
        const company = object(info['company']);
        const position = object(info['position']);
        if (info['is_current'] === false || position?.['is_current'] === false) continue;
        const identifiers = keys([info['company_id'], info['company_name'], info['company_url'], info['company_urn']], companyKey);
        if (company !== undefined) identifiers.push(...organizationAliases(company));
        const companyMatch = identifiers.some((key) => companyKeys.has(key));
        if (!companyMatch) continue;
        const jobTitle = string(info['job_title']) ?? string(position?.['title']);
        if (title && (!jobTitle || !matchTitle(jobTitle))) continue;
        const identityKeys = keys([info['urn'], info['public_identifier'], info['profile_url']], profileKey);
        if (!identityKeys.length || identityKeys.some((key) => seen.has(key))) continue;
        identityKeys.forEach((key) => seen.add(key));
        const companyRecord = company && companyInfo(company);
        const output = project({ company_id: companyRecord?.['company_id'], company_name: companyRecord?.['name'],
            company_url: companyRecord?.['linkedin_url'], job_title: jobTitle, ...info,
            ...(typeof info['job_title'] === 'object' && info['job_title'] !== null ? { job_title: jobTitle } : {}),
        }, employeeFields);
        matches.push(output);
        if (matches.length === limit) break;
    }
    return matches;
};
