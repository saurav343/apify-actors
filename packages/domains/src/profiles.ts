import { isDeepStrictEqual } from 'node:util';
import { ActorError, records, type Handler, type Row } from '@linkedin-actors/core';
import { profileIdentity, profileKey, profileLabel, profileLookupKeys } from '@linkedin-actors/core/profile-identifier';
import {
    assignAliases, entityIndex, includesWords, integerInput, listInput, normalized,
    object, project, string, textInput, words, type Shape,
} from './profile-company-utils.ts';

const location = { country: 'string', city: 'string', full: 'string', postal_code: 'string', country_code: 'string' } as const;
const date = { year: 'scalar', month: 'scalar', day: 'scalar' } as const;
const identityFields = {
    fullname: 'string', first_name: 'string', last_name: 'string', headline: 'string',
    public_identifier: 'string', profile_url: 'url', profile_picture_url: 'url',
    location, urn: 'string', current_company: 'string', current_job_title: 'string', current_company_urn: 'string',
} as const satisfies Shape;
const basicFields = {
    ...identityFields,
    about: 'string', creator_hashtags: ['string'], is_creator: 'scalar', is_influencer: 'scalar',
    is_premium: 'scalar', open_to_work: 'scalar', created_timestamp: 'scalar', show_follower_count: 'scalar',
    background_picture_url: 'url', memorialized: 'scalar', is_top_voice: 'scalar', primary_locale: 'string',
    follower_count: 'scalar', connection_count: 'scalar', top_education_school: {
        name: 'string', urn: 'string', url: 'url', logo_url: 'url',
    }, top_skills: ['string'],
} as const satisfies Shape;
const basicSections = {
    experience: [{
        title: 'string', company: 'string', description: 'string', duration: 'string', start_date: date, end_date: date,
        is_current: 'scalar', company_linkedin_url: 'url', skills: ['string'], skills_url: 'url',
    }],
    education: [{
        school: 'string', degree: 'string', degree_name: 'string', duration: 'string', school_linkedin_url: 'url',
        school_logo_url: 'url', start_date: date, end_date: date, school_id: 'scalar',
    }],
    projects: [{ name: 'string', description: 'string', is_current: 'scalar' }],
    certifications: [{ name: 'string', issuer: 'string', issued_date: 'scalar' }],
    languages: [{ language: 'string', proficiency: 'string' }],
} as const satisfies Shape;
const fullSections = {
    ...basicSections,
    skills: [{ name: 'string', endorsement_count: 'number', endorsements: 'number' }],
    recommendations: [{
        recommender_name: 'string', title: 'string', relationship: 'string', text: 'string', date: 'scalar',
    }],
    honors: [{ title: 'string', name: 'string', issuer: 'string', description: 'string', date: 'scalar' }],
    honors_and_awards: [{ title: 'string', name: 'string', issuer: 'string', description: 'string', date: 'scalar' }],
} as const satisfies Shape;
const aliases = {
    fullname: ['full_name', 'fullName', 'name'], first_name: ['firstName'], last_name: ['lastName'],
    profile_picture_url: ['profilePictureUrl', 'avatar_url'],
    current_job_title: ['job_title', 'currentJobTitle', 'title'], current_company: ['currentCompany'],
} as const;

function basic(profile: Row): Row {
    const info = assignAliases({ ...profile, ...object(profile['basic_info']) }, aliases);
    if (typeof info['location'] === 'string') info['location'] = { full: info['location'] };
    return { ...info, ...profileIdentity(info) };
}

function requestedProfile(identifier: string): string {
    const key = profileKey(identifier);
    if (key === undefined) throw new ActorError('INVALID_INPUT', 'A profile identifier must be a LinkedIn /in/ URL, username, or supported profile URN.');
    return key;
}

function includeAuthorizedEmail(output: Row, info: Row, requested: boolean): void {
    if (requested && info['email_authorized'] === true) {
        const email = info['email'];
        const address = typeof email === 'string' ? email.trim() : email;
        if (address === null || (typeof address === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(address))) {
            output['email'] = address;
        }
    }
}

function profileOutput(profile: Row, includeEmail: boolean, sections: Shape, locale?: string): Row {
    const input = basic(profile);
    if (locale !== undefined) {
        const localizations = object(profile['localized']);
        const localeRow = localizations && Object.entries(localizations)
            .find(([key]) => key.toLowerCase() === locale.toLowerCase())?.[1];
        const localized = object(localeRow);
        if (localized !== undefined) {
            Object.assign(input, project(assignAliases(localized, aliases), {
                fullname: 'string', first_name: 'string', last_name: 'string', headline: 'string',
            }));
        }
    }
    const basicInfo = project(input, basicFields);
    delete basicInfo['current_job_title'];
    includeAuthorizedEmail(basicInfo, input, includeEmail);
    const output = project(profile, sections);
    if (Object.keys(basicInfo).length) output['basic_info'] = basicInfo;
    return output;
}

function currentTitles(profile: Row, info: Row): string[] {
    const specified = string(info['current_job_title']);
    const titles = specified === undefined ? [] : [specified];
    const positions = profile['experience'];
    if (!Array.isArray(positions)) return titles;
    for (const position of positions) {
        const row = object(position);
        if (row?.['is_current'] === true || row?.['is_current'] === 'true' ||
            (row?.['is_current'] === undefined && /\bpresent\b/i.test(string(row?.['duration']) ?? ''))) {
            const title = string(row?.['title']);
            if (title !== undefined) titles.push(title);
        }
    }
    return titles;
}

function uniqueRequests(value: unknown, max: number): string[] {
    return [...new Set(listInput(value, 'usernames', max).map(requestedProfile))];
}

export const profileDetail: Handler = (input, source) => {
    const key = requestedProfile(textInput(input['username'], 'username', true));
    const profile = entityIndex(records(source, 'profiles'), profileLookupKeys, isDeepStrictEqual)(key);
    if (profile === undefined) throw new ActorError('RECORD_NOT_FOUND', 'The authorized profiles do not contain the requested identifier.');
    return [profileOutput(profile, input['includeEmail'] === true, basicSections)];
};

export const profileSearch: Handler = (input, source) => {
    const first = textInput(input['firstname'], 'firstname');
    const last = textInput(input['lastname'], 'lastname');
    const area = textInput(input['location'], 'location');
    const job = textInput(input['current_job_title'], 'current_job_title');
    if (![first, last, area, job].some(words)) throw new ActorError('INVALID_INPUT', 'Provide at least one meaningful profile search filter.');
    const limit = integerInput(input['max_profiles'], 'max_profiles', 100, 5000);
    const matches: Row[] = [];
    const seen = new Set<string>();
    for (const profile of records(source, 'profiles')) {
        const info = basic(profile);
        const titles = currentTitles(profile, info);
        const whereabouts = object(info['location']);
        const parts = string(info['fullname'])?.split(/\s+/u) ?? [];
        if ((first && !includesWords(info['first_name'] ?? parts[0], first)) ||
            (last && !includesWords(info['last_name'] ?? (parts.length > 1 ? parts.slice(1).join(' ') : undefined), last)) ||
            (area && !['full', 'city', 'country', 'country_code', 'postal_code'].some(field => includesWords(whereabouts?.[field], area))) ||
            (job && !titles.some(title => includesWords(title, job)))) continue;
        const profiles = profileLookupKeys(profile);
        if (!profiles.length || profiles.some((key) => seen.has(key))) continue;
        profiles.forEach((key) => seen.add(key));
        const item = project(info, identityFields);
        if (titles[0] !== undefined) item['current_job_title'] = titles[0];
        includeAuthorizedEmail(item, info, input['include_email'] === true);
        matches.push(item);
        if (matches.length === limit) break;
    }
    return matches;
};

function lookupProfile(lookup: (key: string) => Row | undefined, key: string):
    { profile: Row } | { code: 'RECORD_NOT_FOUND' | 'AMBIGUOUS_IDENTIFIER' } {
    try {
        const profile = lookup(key);
        return profile === undefined ? { code: 'RECORD_NOT_FOUND' } : { profile };
    } catch (error) {
        if (error instanceof ActorError && error.code === 'AMBIGUOUS_IDENTIFIER') return { code: error.code };
        throw error;
    }
}

export const profileBatch: Handler = (input, source) => {
    const requested = uniqueRequests(input['usernames'], 1000);
    const lookup = entityIndex(records(source, 'profiles'), profileLookupKeys, isDeepStrictEqual);
    const seen = new Map<Row, string>();
    const results: [string, Row][] = [];
    const failedUsernames: string[] = [];
    const failedReasons: [string, string][] = [];
    const duplicateUsernames: [string, string][] = [];
    for (const key of requested) {
        const label = profileLabel(key);
        const match = lookupProfile(lookup, key);
        if ('code' in match) {
            failedUsernames.push(label);
            failedReasons.push([label, match.code]);
            continue;
        }
        const existing = seen.get(match.profile);
        if (existing !== undefined) duplicateUsernames.push([label, existing]);
        else {
            seen.set(match.profile, label);
            results.push([label, profileOutput(match.profile, input['includeEmail'] === true, basicSections)]);
        }
    }
    return [{
        results: Object.fromEntries(results), failedUsernames,
        totalProcessed: results.length, totalFailed: failedUsernames.length,
        ...(failedReasons.length ? { failedReasons: Object.fromEntries(failedReasons) } : {}),
        ...(duplicateUsernames.length ? { duplicateUsernames: Object.fromEntries(duplicateUsernames) } : {}),
    }];
};

export const profileFullSections: Handler = (input, source) => {
    const requested = uniqueRequests(input['usernames'], 500);
    const locale = textInput(input['locale'], 'locale');
    if (locale && !/^[a-z]{2,3}-[a-z]{2}$/iu.test(locale)) {
        throw new ActorError('INVALID_INPUT', 'locale must use a language-country code such as fr-FR.');
    }
    const lookup = entityIndex(records(source, 'profiles'), profileLookupKeys, isDeepStrictEqual);
    const matches: Row[] = [];
    const seen = new Set<Row>();
    for (const key of requested) {
        const match = lookupProfile(lookup, key);
        if ('code' in match) {
            matches.push({ requested_identifier: profileLabel(key), error: { code: match.code } });
        } else if (!seen.has(match.profile)) {
            seen.add(match.profile);
            matches.push(profileOutput(match.profile, input['includeEmail'] === true, fullSections, locale ? normalized(locale) : undefined));
        }
    }
    return matches;
};
