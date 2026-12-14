import { ActorError, isRow, type Row } from '@linkedin-actors/core';
import { memberUrl, profileKey, profileLabel } from '@linkedin-actors/core/profile-identifier';

export const portfolioProfileSource = 'owner_portfolio_profile';
const profileSelectors = new Map([['01-profile-detail', 'username'], ['05-profile-batch', 'usernames'], ['06-profile-full-sections', 'usernames']]);
export const supportsPortfolioProfile = (actorId: string) => profileSelectors.has(actorId);
const maxBodyBytes = 512 * 1024;
const schoolTypes = new Set<unknown>(['EducationalOrganization', 'CollegeOrUniversity', 'School', 'ElementarySchool', 'MiddleSchool', 'HighSchool', 'Preschool']);

const row = (value: unknown): Row => isRow(value) ? value : {};
const text = (value: unknown): string | undefined => typeof value === 'string' && value.trim() && value.length <= 300 ? value.trim() : undefined;
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : value === undefined ? [] : [value];
const mismatch = () => new ActorError('PORTFOLIO_IDENTITY_UNCONFIRMED', 'The owner-published records did not confirm the requested LinkedIn profile.');
const badResponse = () => new ActorError('PORTFOLIO_BAD_RESPONSE', 'A public publisher returned an invalid or oversized response.');
type Member = NonNullable<ReturnType<typeof memberUrl>>;
type OwnerProfile = { profile: Row; provenance: Row };

function exactMember(value: unknown, key: string): boolean {
  const url = typeof value === 'string' ? memberUrl(value) : undefined;
  return url !== undefined && profileKey(url.url) === key;
}

async function read(url: URL, accept: string, fetchPublic: typeof fetch) {
  const github = url.hostname === 'api.github.com';
  let response: Response;
  try {
    response = await fetchPublic(url, { redirect: 'error', signal: AbortSignal.timeout(6000), headers: {
      Accept: accept, 'User-Agent': 'ActorStudioOwnerPortfolio/0.1',
      ...(github ? { 'X-GitHub-Api-Version': '2026-03-10' } : {}),
    } });
  } catch { throw new ActorError('PORTFOLIO_UNAVAILABLE', 'The public publisher could not be reached.'); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 404) throw mismatch();
    throw new ActorError('PORTFOLIO_UNAVAILABLE', `The public publisher returned HTTP ${response.status}.`);
  }
  const expectedType = github ? /\bjson\b/i : /^text\/html\b/i;
  if (!response.body || !expectedType.test(response.headers.get('content-type') ?? '') ||
      Number(response.headers.get('content-length')) > maxBodyBytes) {
    await response.body?.cancel().catch(() => {});
    throw badResponse();
  }
  const body = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await body.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > maxBodyBytes) {
        await body.cancel().catch(() => {});
        throw badResponse();
      }
      chunks.push(next.value);
    }
    return { body: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes)), modified: response.headers.get('last-modified') };
  } catch (error) {
    if (error instanceof ActorError) throw error;
    throw badResponse();
  } finally { body.releaseLock(); }
}

function parseJson(body: string): unknown {
  try { return JSON.parse(body) as unknown; }
  catch { throw badResponse(); }
}

function verifiedPerson(html: string, key: string): Row {
  const people: Row[] = [];
  for (const script of html.matchAll(/<script\b[^>]*\btype\s*=\s*(["'])application\/ld\+json\1[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    // Other structured blocks can describe the site, a project, or a different person.
    const parsed = parseJson(script[2]!);
    const entries = list(parsed).flatMap(entry => [entry, ...list(row(entry)['@graph'])]);
    people.push(...entries.filter(isRow).filter(entry => list(entry['@type']).includes('Person') &&
      list(entry['sameAs']).some(link => exactMember(link, key))));
  }
  if (people.length !== 1) throw mismatch();
  return people[0]!;
}

function siteUrl(value: unknown, handle: string): URL | undefined {
  const url = typeof value === 'string' && value.length <= 300 ? URL.parse(value) : null;
  if (!url || url.protocol !== 'https:' || url.hostname !== `${handle}.github.io` ||
      url.username || url.password || url.port || url.search || url.hash) return undefined;
  return url;
}

function dateTime(value: unknown): string | undefined {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : undefined;
}

function accountProfile(account: Row, identity: Member, handle: string): OwnerProfile {
  const fullname = text(account['name']);
  if (account['type'] !== 'User' || !fullname) throw mismatch();
  const place = text(account['location']);
  const location = place && /^[\p{L}\p{M} .,'’()-]{1,100}$/u.test(place) ? { location: { full: place } } : {};
  const updated = dateTime(account['updated_at']);
  return {
    profile: { basic_info: { fullname, profile_url: identity.url, public_identifier: identity.slug, ...location } },
    provenance: { provider: portfolioProfileSource, origin: 'owner_published_github_profile',
      publisher_url: `https://github.com/${handle}`, identity_evidence: ['github_public_social_account'],
      retrieved_at: new Date().toISOString(), ...(updated ? { publisher_account_updated_at: updated } : {}) },
  };
}

async function acquireOwnerProfile(identity: Member, key: string, fetchPublic: typeof fetch): Promise<OwnerProfile> {
  const handle = identity.slug.toLowerCase().replaceAll('-', '');
  if (!/^[a-z0-9]{1,39}$/.test(handle)) throw mismatch();
  const github = new URL(`https://api.github.com/users/${handle}`);
  const links = await read(new URL(`${github.href}/social_accounts`), 'application/vnd.github+json', fetchPublic);
  const accounts = parseJson(links.body);
  if (!Array.isArray(accounts) || !accounts.some(account => isRow(account) && account['provider'] === 'linkedin' &&
      exactMember(account['url'], key))) throw mismatch();
  const details = await read(github, 'application/vnd.github+json', fetchPublic);
  const account = row(parseJson(details.body));
  if (text(account['login'])?.toLowerCase() !== handle) throw mismatch();
  const site = siteUrl(account['blog'], handle);
  if (!site) return accountProfile(account, identity, handle);
  const page = await read(site, 'text/html', fetchPublic);
  const person = verifiedPerson(page.body, key);
  const fullname = text(person['name']);
  if (!fullname) throw badResponse();
  const headline = text(person['jobTitle']);
  const address = row(person['address']);
  const city = text(address['addressLocality']);
  const country = text(address['addressCountry']);
  const education = list(person['alumniOf']).flatMap(entry => {
    const institution = row(entry);
    if (!list(institution['@type']).some(type => schoolTypes.has(type))) return [];
    const school = text(institution['name']);
    return school ? [{ school }] : [];
  });
  const lastModified = dateTime(page.modified);
  return {
    profile: {
      basic_info: { fullname, profile_url: identity.url, public_identifier: identity.slug,
        ...(headline ? { headline } : {}), ...(city || country ? { location: { ...(city ? { city } : {}), ...(country ? { country } : {}) } } : {}) },
      ...(education.length ? { education } : {}),
    },
    provenance: { provider: portfolioProfileSource, origin: 'owner_published_portfolio', publisher_url: site.href,
      identity_evidence: ['github_public_social_account', 'portfolio_person_same_as'], retrieved_at: new Date().toISOString(),
      ...(lastModified ? { publisher_page_last_modified_at: lastModified } : {}) },
  };
}

export function portfolioProfiles(approvedUrls: readonly string[], fetchPublic: typeof fetch = fetch) {
  const approved = new Map<string, Member>();
  for (const value of approvedUrls) {
    const profile = memberUrl(value.trim());
    const key = profile && profileKey(profile.url);
    if (!key || !profile) throw new Error('ACTOR_PORTFOLIO_PROFILE_URLS must contain approved LinkedIn /in/ URLs.');
    approved.set(key, profile);
  }

  const selectors = (actorId: string, input: Row) => list(input[profileSelectors.get(actorId) ?? '']);
  return {
    enabled: approved.size > 0,
    covers: (actorId: string, input: Row) => selectors(actorId, input).some(value => approved.has(profileKey(value) ?? '')),
    async acquire(input: Row, actorId = '01-profile-detail') {
      if (input['includeEmail'] === true) throw new ActorError('PORTFOLIO_OUT_OF_SCOPE', 'The owner profile source does not retrieve email addresses.');
      const keys = new Set(selectors(actorId, input).map(value => {
        const key = profileKey(value);
        if (!key) throw new ActorError('INVALID_INPUT', 'Enter LinkedIn profile URLs, usernames, or supported member identifiers.');
        return key;
      }));
      const matches = new Map<string, OwnerProfile>();
      const unresolved = new Map<string, string>();
      const single = profileSelectors.get(actorId) === 'username';
      for (const key of keys) {
        const identity = approved.get(key);
        if (!identity) {
          unresolved.set(key, 'PORTFOLIO_OUT_OF_SCOPE');
          continue;
        }
        try { matches.set(key, await acquireOwnerProfile(identity, key, fetchPublic)); }
        catch (error) {
          if (single || !(error instanceof ActorError) || error.code !== 'PORTFOLIO_IDENTITY_UNCONFIRMED') throw error;
          unresolved.set(key, error.code);
        }
      }
      const actorInput = { ...input, sourceData: { profiles: Array.from(matches.values(), item => item.profile) } };
      const primary = matches.values().next().value;
      if (single && !primary) throw new ActorError('PORTFOLIO_OUT_OF_SCOPE', 'This profile is outside the operator-approved scope.');
      const provenance = single ? primary!.provenance : {
        provider: portfolioProfileSource, origin: 'owner_published_profiles',
        records: Object.fromEntries(Array.from(matches, ([key, item]) => [profileLabel(key), item.provenance])),
        ...(unresolved.size ? { unresolved: Object.fromEntries(Array.from(unresolved, ([key, code]) => [profileLabel(key), code])) } : {}),
      };
      return { actorInput, displayOnly: true as const, provenance,
        ...(actorId === '06-profile-full-sections' ? {
          provenanceForRow: (output: Row) => {
            const key = profileKey(row(output['basic_info'])['profile_url']);
            return (key && matches.get(key)?.provenance) ||
              { provider: portfolioProfileSource, origin: 'not_acquired' };
          },
        } : {}) };
    },
  };
}
