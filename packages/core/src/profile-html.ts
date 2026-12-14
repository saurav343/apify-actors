import { Buffer } from 'node:buffer';
import { parse } from 'parse5';
import { ActorError, isRow } from './contracts.ts';
import type { Row } from './contracts.ts';
import { memberUrl } from './profile-identifier.ts';

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function linkedInMemberUrl(value: unknown): string | undefined {
  const candidate = text(value);
  return candidate ? memberUrl(candidate)?.url : undefined;
}

function linkedinImage(value: unknown): string | undefined {
  const candidate = text(isRow(value) ? value['url'] ?? value['contentUrl'] : value);
  if (!candidate) return undefined;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function people(value: unknown, depth = 0): Row[] {
  if (depth > 8) return [];
  if (Array.isArray(value)) return value.flatMap(node => people(node, depth + 1));
  if (!isRow(value)) return [];
  const type = value['@type'];
  if (type === 'Person' || (Array.isArray(type) && type.includes('Person'))) return [value];
  return [...people(value['mainEntity'], depth + 1), ...people(value['@graph'], depth + 1)];
}

function defined(properties: Row): Row {
  return Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== undefined));
}

function list(value: unknown): unknown[] {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

function name(value: unknown): string | undefined { return text(isRow(value) ? value['name'] : value); }

function partialDate(value: unknown): Row | undefined {
  const date = typeof value === 'string' ? /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?$/u.exec(value) : null;
  return date ? defined({ year: Number(date[1]), month: date[2] && Number(date[2]), day: date[3] && Number(date[3]) }) : undefined;
}

function personSections(person: Row, info: Row): Row {
  const address = isRow(person['address']) ? person['address'] : {};
  const location = defined({ city: text(address['addressLocality']), country: name(address['addressCountry']),
    postal_code: text(address['postalCode']), full: text(person['address']) });
  if (Object.keys(location).length) info['location'] = location;
  const employment = list(person['worksFor']).filter(isRow);
  const company = name(employment.find(item => !text(item['endDate']) && name(item)));
  if (company) info['current_company'] = company;
  const experience = employment.map(item => defined({
    company: name(item), title: text(item['jobTitle']), description: text(item['description']),
    company_linkedin_url: text(item['url']), start_date: partialDate(item['startDate']), end_date: partialDate(item['endDate']),
  })).filter(item => Object.keys(item).length);
  const schools = list(person['alumniOf']).filter(isRow).filter(item => name(item));
  const education = schools.map(item => defined({ school: name(item), degree: text(item['degree']),
    school_linkedin_url: text(item['url']), start_date: partialDate(item['startDate']), end_date: partialDate(item['endDate']) }));
  const school = schools[0];
  if (school) info['top_education_school'] = defined({ name: name(school), url: text(school['url']) });
  const skills = list(person['knowsAbout']).map(name).filter((skill): skill is string => skill !== undefined);
  if (skills.length) info['top_skills'] = [...new Set(skills)];
  const certifications = list(person['hasCredential']).filter(isRow).filter(item => name(item)).map(item =>
    defined({ name: name(item), issuer: name(item['recognizedBy']), issued_date: text(item['dateCreated']) }));
  const languages = list(person['knowsLanguage']).filter(item => name(item)).map(item =>
    defined({ language: name(item), proficiency: isRow(item) ? text(item['proficiency']) : undefined }));
  return Object.fromEntries(Object.entries({ experience, education, certifications, languages }).filter(([, rows]) => rows.length));
}

function readMarkup(html: string) {
  let canonical: string | undefined;
  const metadata = new Map<string, string>();
  const scripts: string[] = [];
  const stack = [...parse(html).childNodes].reverse();
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (!('tagName' in node)) continue;
    const { attrs } = node;
    const attribute = (key: string) => attrs.find(item => item.name === key)?.value;
    if (node.tagName === 'link' && attribute('rel')?.toLowerCase() === 'canonical') {
      canonical ??= attribute('href');
    } else if (node.tagName === 'meta') {
      const content = attribute('content');
      if (content !== undefined) for (const key of ['property', 'name']) {
        const value = attribute(key);
        if (value !== undefined && !metadata.has(`${key}:${value}`)) metadata.set(`${key}:${value}`, content);
      }
    } else if (node.tagName === 'script' && attribute('type')?.toLowerCase() === 'application/ld+json') {
      scripts.push(node.childNodes.map(child => 'value' in child ? child.value : '').join(''));
    }
    for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]!);
  }
  return { canonical, metadata, scripts };
}

/** Parse a document provided by the caller. No remote fetch or script execution. */
export function parseOwnedProfileHtml(html: string): Row {
  if (Buffer.byteLength(html) > 1024 * 1024) {
    throw new ActorError('DATA_LIMIT', 'Authorized profile HTML exceeds 1 MiB.');
  }
  const markup = readMarkup(html);
  const property = (key: string) => markup.metadata.get(`property:${key}`);
  const canonical = linkedInMemberUrl(markup.canonical) ?? linkedInMemberUrl(property('og:url'));
  const candidates: Row[] = [];
  for (const script of markup.scripts) {
    let document: unknown;
    try {
      document = JSON.parse(script);
    } catch {
      continue; // Other JSON-LD scripts or supported metadata may still be usable.
    }
    candidates.push(...people(document));
  }
  const matching = canonical ? candidates.find(person => linkedInMemberUrl(person['url']) === canonical) : undefined;
  const person = matching ?? (candidates.length === 1 && (!canonical || !linkedInMemberUrl(candidates[0]?.['url']))
    ? candidates[0]
    : undefined);
  const url = canonical ?? linkedInMemberUrl(person?.['url']);
  if (!url) {
    throw new ActorError('UNSUPPORTED_PROFILE_HTML', 'HTML must identify its LinkedIn member profile.');
  }
  const info: Row = { profile_url: url, public_identifier: memberUrl(url)!.slug };
  const fields = {
    fullname: text(person?.['name']) ?? text(property('og:title'))?.replace(/\s+\|\s+LinkedIn$/i, ''),
    first_name: text(person?.['givenName']) ?? text(property('profile:first_name')),
    last_name: text(person?.['familyName']) ?? text(property('profile:last_name')),
    headline: text(person?.['jobTitle']),
    about: text(person?.['description']) ?? text(property('og:description')) ?? text(markup.metadata.get('name:description')),
    profile_picture_url: linkedinImage(person?.['image']) ?? linkedinImage(property('og:image')),
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) info[key] = value;
  }
  const sections = person ? personSections(person, info) : {};
  if (Object.keys(info).length === 2 && !Object.keys(sections).length) {
    throw new ActorError('UNSUPPORTED_PROFILE_HTML', 'HTML did not contain readable profile attributes.');
  }
  return { basic_info: info, ...sections };
}
