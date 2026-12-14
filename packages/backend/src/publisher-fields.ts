import { ActorError, isRow, type Collection, type Row } from '@linkedin-actors/core';
import { memberUrl, profileKey } from '@linkedin-actors/core/profile-identifier';
import { companyKey } from '@linkedin-actors/domains/companies';
import { jobIdentifier } from '@linkedin-actors/domains/jobs';
import { postIdentifier } from '@linkedin-actors/domains/posts';

type Identifier = (value: unknown) => string | undefined;
interface PublisherContract {
  collection: Collection;
  selector: string;
  identify: Identifier;
  paths: RegExp;
  commaSeparated?: true;
  normalize: (fields: Row, linkedinUrl: string, key: string) => Row;
}

export function badFeed(): ActorError {
  return new ActorError('PUBLISHER_BAD_RESPONSE', 'The publisher returned a malformed, unapproved, or conflicting record.');
}

function fieldsOf(row: Row, keys: readonly string[], accepts: (value: unknown) => boolean): Row {
  const entries = keys.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]] as const);
  if (entries.some(([, value]) => value !== null && !accepts(value))) throw badFeed();
  return Object.fromEntries(entries);
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isAmount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isTextArray = (value: unknown) => Array.isArray(value) && value.every(isText);

function section(row: Row, key: string): Row {
  const value = row[key];
  if (value === undefined || value === null) return {};
  if (!isRow(value)) throw badFeed();
  return value;
}

function profile(fields: Row, linkedinUrl: string): Row {
  const basic = section(fields, 'basic_info');
  if (![basic['fullname'], basic['first_name'], basic['last_name']].some(isText)) throw badFeed();
  const identity = memberUrl(linkedinUrl)!;
  return {
    ...fieldsOf(fields, ['experience', 'education', 'projects', 'certifications', 'languages', 'skills', 'recommendations',
      'honors', 'honors_and_awards'], value => Array.isArray(value) && value.every(isRow)),
    ...fieldsOf(fields, ['localized'], isRow),
    basic_info: { ...fieldsOf(basic, ['fullname', 'first_name', 'last_name', 'headline', 'about', 'current_company',
      'primary_locale', 'profile_picture_url', 'background_picture_url'], isText), ...fieldsOf(basic, ['location'], isRow),
      profile_url: identity.url, public_identifier: identity.slug },
  };
}

function company(fields: Row, linkedinUrl: string): Row {
  const basic = section(fields, 'basic_info');
  if (!isText(basic['name'])) throw badFeed();
  const stats = fieldsOf(section(fields, 'stats'), ['employee_count', 'follower_count'], isCount);
  return {
    basic_info: { ...fieldsOf(basic, ['name', 'description', 'website', 'industry', 'logo_url', 'cover_image_url',
      'company_size', 'company_type'], isText), ...fieldsOf(basic, ['industries', 'specialties'], isTextArray), linkedin_url: linkedinUrl },
    ...(Object.keys(stats).length ? { stats } : {}),
    ...fieldsOf(fields, ['locations', 'funding'], isRow),
  };
}

function post(fields: Row, linkedinUrl: string, key: string): Row {
  const content = fieldsOf(fields, ['text', 'type', 'created_at'], isText);
  if (!isText(content['text'])) throw badFeed();
  return { id: key, url: linkedinUrl, ...content,
    ...fieldsOf(fields, ['author', 'article', 'document'], isRow),
    ...fieldsOf(fields, ['media'], value => Array.isArray(value) && value.every(isRow)) };
}

function job(fields: Row, linkedinUrl: string, key: string): Row {
  const info = section(fields, 'job_info');
  if (!isText(info['title'])) throw badFeed();
  const sections: Row = {
    job_id: key,
    job_info: { ...fieldsOf(info, ['title', 'description', 'location', 'employment_status', 'experience_level', 'posted_at',
      'workplace_type'], isText), ...fieldsOf(info, ['is_remote_allowed'], value => typeof value === 'boolean'), job_url: linkedinUrl },
  };
  if (Object.hasOwn(fields, 'company_info')) {
    const employer = section(fields, 'company_info');
    sections['company_info'] = fields['company_info'] === null ? null : {
      ...fieldsOf(employer, ['name', 'description', 'logo_url', 'company_url'], isText),
      ...fieldsOf(employer, ['staff_count'], isCount), ...fieldsOf(employer, ['industries'], isTextArray),
    };
  }
  if (Object.hasOwn(fields, 'salary_info')) {
    const salary = section(fields, 'salary_info');
    sections['salary_info'] = fields['salary_info'] === null ? null : { ...fieldsOf(salary, ['min_salary', 'max_salary'], isAmount),
      ...fieldsOf(salary, ['currency_code', 'pay_period'], isText) };
  }
  return sections;
}

const profiles = { collection: 'profiles', selector: 'usernames', identify: profileKey, paths: /^\/in\//, normalize: profile } as const;
export const publisherContracts = new Map<string, PublisherContract>([
  ['01-profile-detail', { ...profiles, selector: 'username' }],
  ['02-company-detail', { collection: 'companies', selector: 'identifier', identify: companyKey, paths: /^\/company\//, normalize: company }],
  ['05-profile-batch', profiles],
  ['06-profile-full-sections', profiles],
  ['13-post-detail', { collection: 'posts', selector: 'post_urls', identify: postIdentifier, paths: /^\/(?:posts|feed\/update)\//,
    normalize: post, commaSeparated: true }],
  ['15-job-detail', { collection: 'jobs', selector: 'job_id', identify: jobIdentifier, paths: /^\/jobs\/view\//,
    normalize: job, commaSeparated: true }],
]);
