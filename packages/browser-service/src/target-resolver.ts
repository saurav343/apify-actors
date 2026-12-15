import type { Row } from '@linkedin-actors/core';
import { isApprovedLocalTestHost, isPermittedExternalPublicHost } from '../../acquisition-contract/src/index.ts';
import type { ExtractionRecipe } from '../../browser-extractor/src/index.ts';

export interface ResolvedBrowserTarget {
  targetUrls: string[];
  requiredOrigin: string;
  sourceType: 'controlled_local_page' | 'browser_recipe_extraction' | 'permitted_external_public_page';
  summaryLabel: string;
}

export class TargetResolutionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'TargetResolutionError';
    this.status = status;
    this.code = code;
  }
}

function firstString(input: Row, keys: readonly string[]): string | undefined {
  for (const k of keys) {
    const v = input[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
}

function listStrings(input: Row, keys: readonly string[]): string[] {
  for (const k of keys) {
    const v = input[k];
    if (Array.isArray(v)) {
      const items = v.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(s => s.trim());
      if (items.length) return items;
    }
  }
  return [];
}

function isControlledIdentifier(value: string): boolean {
  const lower = value.toLowerCase();
  return lower.startsWith('controlled-') || /^90\d{4,}$/u.test(lower);
}

function resolveWikidataQid(raw: string): string | undefined {
  const match = /^wikidata:(q\d+)$/iu.exec(raw.trim());
  return match?.[1] ? `https://www.wikidata.org/wiki/${match[1].toUpperCase()}` : undefined;
}

function isApprovedDirectUrl(raw: string, extraHosts?: readonly string[]): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return isApprovedLocalTestHost(parsed.hostname.toLowerCase(), extraHosts);
  } catch {
    return false;
  }
}

/**
 * Resolves normal Actor input values into controlled/permitted browser target URLs
 * without requiring manual raw URL boxes in normal user workflows.
 * Blocks unauthorized external domains (e.g. unapproved linkedin.com targets).
 */
function isApprovedExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && isPermittedExternalPublicHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function resolveTargetForActorInput(params: {
  actorId: string;
  input: Row;
  serviceBaseUrl: string;
  explicitTargetUrl?: string;
  approvedLocalTestHosts?: readonly string[];
  recipes?: readonly ExtractionRecipe[];
}): ResolvedBrowserTarget {
  const { actorId, input, serviceBaseUrl, explicitTargetUrl, approvedLocalTestHosts, recipes } = params;

  if (explicitTargetUrl) {
    if (isApprovedDirectUrl(explicitTargetUrl, approvedLocalTestHosts)) {
      const parsed = new URL(explicitTargetUrl);
      return {
        targetUrls: [explicitTargetUrl],
        requiredOrigin: `${parsed.protocol}//${parsed.hostname}/*`,
        sourceType: 'controlled_local_page',
        summaryLabel: explicitTargetUrl,
      };
    }
    if (isApprovedExternalUrl(explicitTargetUrl)) {
      const parsed = new URL(explicitTargetUrl);
      return {
        targetUrls: [explicitTargetUrl],
        requiredOrigin: `${parsed.protocol}//${parsed.hostname}/*`,
        sourceType: 'permitted_external_public_page',
        summaryLabel: `Permitted Public Source (${parsed.hostname})`,
      };
    }
    throw new TargetResolutionError(
      403,
      'SOURCE_NOT_AUTHORIZED',
      `Target URL "${explicitTargetUrl}" is not on an approved local, controlled, or permitted public host. Direct unapproved LinkedIn extraction is blocked.`,
    );
  }

  // Extract raw identifier/query from the Actor's normal input fields
  const rawList = listStrings(input, ['usernames', 'company_names', 'identifier', 'job_id', 'post_urls', 'postIds', 'keywords']);
  const single = firstString(input, [
    'username',
    'company_name',
    'identifier',
    'job_id',
    'post_url',
    'keywords',
    'keyword',
    'query',
    'firstname',
    'lastname',
    'location',
    'current_job_title',
  ]);
  const candidates = rawList.length ? rawList : single ? [single] : [];

  // 1. If candidates are already approved local/controlled or permitted public HTTP(S) URLs, verify and run directly
  if (candidates.length && candidates.every(c => /^https?:\/\//iu.test(c))) {
    const allLocal = candidates.every(c => isApprovedDirectUrl(c, approvedLocalTestHosts));
    const allPermittedExternal = candidates.every(c => isApprovedExternalUrl(c));
    if (!allLocal && !allPermittedExternal) {
      const badUrl = candidates.find(c => !isApprovedDirectUrl(c, approvedLocalTestHosts) && !isApprovedExternalUrl(c)) ?? candidates[0]!;
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        `Source "${badUrl}" is not an authorized local or permitted source. Phase 3 respects site permissions and refuses unauthorized LinkedIn scraping.`,
      );
    }
    const firstParsed = new URL(candidates[0]!);
    return {
      targetUrls: candidates,
      requiredOrigin: `${firstParsed.protocol}//${firstParsed.hostname}/*`,
      sourceType: allLocal ? 'controlled_local_page' : 'permitted_external_public_page',
      summaryLabel: allLocal ? candidates.join(', ') : `Permitted Public Source (${firstParsed.hostname})`,
    };
  }

  // 2. If a user saved a custom recipe matching this Actor with a local hostPattern, route if controlled identifier
  const baseOrigin = `${new URL(serviceBaseUrl).protocol}//${new URL(serviceBaseUrl).hostname}/*`;
  const firstCandidate = candidates[0] ?? '';

  // Block explicit LinkedIn URLs cleanly if they weren't caught above
  if (candidates.some(c => /linkedin\.com|lnkd\.in/iu.test(c))) {
    throw new TargetResolutionError(
      403,
      'SOURCE_NOT_AUTHORIZED',
      `Direct LinkedIn browser extraction for "${firstCandidate}" requires explicit source authorization not active in this environment. Use an authorized local/controlled target (e.g. "controlled-aarav", "controlled-acme", "900001") or Mode A approved feeds.`,
    );
  }

  // 3. Map explicit controlled sandbox identifiers/queries cleanly across all Actor families
  const normalizedToken = firstCandidate.trim();
  const controlledQuery = /^controlled\b/iu.test(normalizedToken);

  if (actorId === '01-profile-detail') {
    const wdUrl = resolveWikidataQid(normalizedToken);
    if (wdUrl) {
      return {
        targetUrls: [wdUrl],
        requiredOrigin: 'https://www.wikidata.org/*',
        sourceType: 'permitted_external_public_page',
        summaryLabel: `Permitted Public Source (www.wikidata.org · ${normalizedToken.toUpperCase()})`,
      };
    }
    if (!isControlledIdentifier(normalizedToken)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        `No authorized browser source is registered for profile "${normalizedToken}". For controlled verification enter "controlled-aarav", or use "wikidata:Q937" for permitted public Wikidata entity extraction.`,
      );
    }
    return {
      targetUrls: [`${serviceBaseUrl}/controlled/profiles/${encodeURIComponent(normalizedToken.toLowerCase())}`],
      requiredOrigin: baseOrigin,
      sourceType: recipes?.length ? 'browser_recipe_extraction' : 'controlled_local_page',
      summaryLabel: `Controlled Profile (${normalizedToken})`,
    };
  }

  if (actorId === '05-profile-batch' || actorId === '06-profile-full-sections') {
    const wdUrls = candidates.map(resolveWikidataQid);
    if (candidates.length && wdUrls.every((u): u is string => Boolean(u))) {
      return {
        targetUrls: wdUrls,
        requiredOrigin: 'https://www.wikidata.org/*',
        sourceType: 'permitted_external_public_page',
        summaryLabel: `Permitted Public Source (www.wikidata.org · ${candidates.length})`,
      };
    }
    if (!candidates.length || !candidates.every(isControlledIdentifier)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Multi-profile browser extraction requires controlled/authorized identifiers (e.g. "controlled-aarav", "controlled-priya", or "wikidata:Q937").',
      );
    }
    return {
      targetUrls: candidates.map(c => `${serviceBaseUrl}/controlled/profiles/${encodeURIComponent(c.toLowerCase())}`),
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Profiles (${candidates.length})`,
    };
  }

  if (actorId === '03-profile-search') {
    if (!controlledQuery && !candidates.some(c => /^(aarav|priya|bengaluru|pune|veridian)/iu.test(c))) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Controlled profile search verification uses a keyword starting with "controlled" (or controlled fixture name/location like "Aarav" / "Bengaluru").',
      );
    }
    return {
      targetUrls: [`${serviceBaseUrl}/controlled/search/profiles?q=${encodeURIComponent(normalizedToken)}`],
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Profile Search (${normalizedToken})`,
    };
  }

  if (actorId === '02-company-detail') {
    const wikidataUrls = candidates.map(resolveWikidataQid);
    if (candidates.length && wikidataUrls.every((u): u is string => Boolean(u))) {
      return {
        targetUrls: wikidataUrls,
        requiredOrigin: 'https://www.wikidata.org/*',
        sourceType: 'permitted_external_public_page',
        summaryLabel: `Permitted Public Source (www.wikidata.org · ${candidates.join(', ')})`,
      };
    }
    if (!isControlledIdentifier(normalizedToken)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'No authorized browser source for this company identifier. Use "controlled-acme" for controlled verification or "wikidata:Q2283" for permitted public Wikidata extraction.',
      );
    }
    return {
      targetUrls: candidates.filter(isControlledIdentifier).map(c => `${serviceBaseUrl}/controlled/companies/${encodeURIComponent(c.toLowerCase())}`),
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Company (${candidates.join(', ')})`,
    };
  }

  if (actorId === '04-company-search') {
    if (!controlledQuery) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Controlled company search verification uses a keyword starting with "controlled" (e.g. "controlled labs").',
      );
    }
    return {
      targetUrls: [`${serviceBaseUrl}/controlled/search/companies?q=${encodeURIComponent(normalizedToken)}`],
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Company Search (${normalizedToken})`,
    };
  }

  if (actorId === '07-company-employees') {
    if (!isControlledIdentifier(normalizedToken)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Use a controlled company identifier (e.g. "controlled-acme") for controlled employee directory verification.',
      );
    }
    return {
      targetUrls: [`${serviceBaseUrl}/controlled/companies/${encodeURIComponent(normalizedToken.toLowerCase())}/employees`],
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Employees (${normalizedToken})`,
    };
  }

  if (actorId === '08-company-posts-batch' || actorId === '12-company-posts') {
    if (!candidates.length || !candidates.every(isControlledIdentifier)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Use a controlled company identifier (e.g. "controlled-acme") for controlled company posts verification.',
      );
    }
    return {
      targetUrls: candidates.map(c => `${serviceBaseUrl}/controlled/companies/${encodeURIComponent(c.toLowerCase())}/posts`),
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Company Posts (${candidates.length})`,
    };
  }

  if (actorId === '09-profile-posts' || actorId === '10-mass-profile-posts') {
    if (!candidates.length || !candidates.every(isControlledIdentifier)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Use a controlled profile identifier (e.g. "controlled-aarav") for controlled profile posts verification.',
      );
    }
    return {
      targetUrls: candidates.map(c => `${serviceBaseUrl}/controlled/profiles/${encodeURIComponent(c.toLowerCase())}/posts`),
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Profile Posts (${candidates.length})`,
    };
  }

  if (actorId === '11-posts-search' || actorId === '14-jobs-search') {
    if (!controlledQuery) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        `Controlled verification for ${actorId} uses a keyword starting with "controlled" (e.g. "controlled engineer").`,
      );
    }
    const route = actorId === '14-jobs-search' ? '/controlled/search/jobs' : '/controlled/search/posts';
    return {
      targetUrls: [`${serviceBaseUrl}${route}?q=${encodeURIComponent(normalizedToken)}`],
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Search (${normalizedToken})`,
    };
  }

  if (actorId === '15-job-detail') {
    if (!candidates.length || !candidates.every(isControlledIdentifier)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        'Use a controlled job ID (e.g. "900001") for controlled job extraction verification.',
      );
    }
    return {
      targetUrls: candidates.map(c => `${serviceBaseUrl}/controlled/jobs/${encodeURIComponent(c)}`),
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Job (${candidates.join(', ')})`,
    };
  }

  if (['13-post-detail', '16-profile-reactions', '17-post-reactions', '18-profile-comments', '19-post-engagements', '20-post-reshares'].includes(actorId)) {
    if (!candidates.length || !candidates.every(isControlledIdentifier)) {
      throw new TargetResolutionError(
        403,
        'SOURCE_NOT_AUTHORIZED',
        `Use a controlled identifier (e.g. "900001" or "controlled-aarav") for ${actorId} verification.`,
      );
    }
    const view = (actorId === '16-profile-reactions' || actorId === '17-post-reactions') ? 'reactions'
      : (actorId === '18-profile-comments' || actorId === '19-post-engagements') ? 'comments'
      : actorId === '20-post-reshares' ? 'reshares'
      : 'post';
    return {
      targetUrls: candidates.map(c => `${serviceBaseUrl}/controlled/posts/${encodeURIComponent(c)}?view=${view}`),
      requiredOrigin: baseOrigin,
      sourceType: 'controlled_local_page',
      summaryLabel: `Controlled Engagement (${candidates.join(', ')})`,
    };
  }

  throw new TargetResolutionError(
    403,
    'SOURCE_NOT_AUTHORIZED',
    `No authorized browser extraction target exists for Actor "${actorId}".`,
  );
}
