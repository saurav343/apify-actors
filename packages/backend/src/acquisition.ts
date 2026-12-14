import { ActorError, isRow, validateActorInput, type ActorDefinition, type Row } from '@linkedin-actors/core';
import { companyKey } from '@linkedin-actors/domains/companies';
import { acquireLinkedInCompanyPosts, communityConfiguration, linkedinCompanyPostsActor, linkedinCommunitySource,
  type CommunityOperatorOptions } from './linkedin-community.ts';
import { acquireNycJobs, nycJobsActor, nycJobsSource } from './nyc-jobs.ts';
import { publisherFeeds, publisherFeedSource } from './publisher-feed.ts';
import { publisherContracts } from './publisher-fields.ts';
import { portfolioProfiles, portfolioProfileSource, supportsPortfolioProfile } from './portfolio-profile.ts';
import { createWikidataCompany, supportsWikidataCompany, wikidataCompanyDetailsActor, wikidataCompanySource } from './wikidata-company.ts';

export const linkedinCapabilities: Readonly<Record<string, string>> = Object.freeze({
  '01-profile-detail': 'profile_details', '02-company-detail': 'company_details',
  '03-profile-search': 'profile_search', '04-company-search': 'company_search',
  '05-profile-batch': 'profile_details', '06-profile-full-sections': 'profile_full_sections',
  '07-company-employees': 'company_employees', '08-company-posts-batch': 'company_posts',
  '09-profile-posts': 'member_posts', '10-mass-profile-posts': 'member_posts', '11-posts-search': 'post_search',
  '12-company-posts': 'company_posts', '13-post-detail': 'post_details',
  '14-jobs-search': 'job_search', '15-job-detail': 'job_details',
  '16-profile-reactions': 'member_reactions', '17-post-reactions': 'post_reactions',
  '18-profile-comments': 'member_comments', '19-post-engagements': 'post_comments_and_replies', '20-post-reshares': 'post_reshares',
});

interface AcquiredSource {
  actorInput: Row;
  missingIds?: string[];
  provenance: Row;
  provenanceForRow?: (row: Row) => Row;
  displayOnly?: true;
}

interface AcquisitionAdapter {
  id: string;
  actorId: string;
  input: Row;
  acquire: (input: Row) => Promise<AcquiredSource>;
}

const mixedCompanySources = 'mixed_company_sources';
type MatchedCompanySource = AcquiredSource & { source: string };

async function companyMatches(acquire: () => Promise<AcquiredSource>, source: string, identifiers: string[]) {
  try {
    const matched = await acquire();
    return { matched: { ...matched, source }, missingIds: matched.missingIds ?? [] };
  } catch (error) {
    if (!(error instanceof ActorError) || !['RECORD_NOT_FOUND', 'WIKIDATA_NO_MATCH', 'WIKIDATA_UNSUPPORTED_IDENTIFIER'].includes(error.code)) throw error;
    return { missingIds: identifiers };
  }
}

function companyRecords(source: AcquiredSource): Row[] {
  const data = source.actorInput['sourceData'];
  return isRow(data) && Array.isArray(data['companies']) ? data['companies'].filter(isRow) : [];
}

function companyUrl(row: Row): unknown {
  return isRow(row['basic_info']) ? row['basic_info']['linkedin_url'] : undefined;
}

function combineCompanyMatches(input: Row, sources: MatchedCompanySource[], missing: string[], displayOnly: boolean): MatchedCompanySource {
  const primary = sources[0];
  if (!primary) throw new ActorError('RECORD_NOT_FOUND', 'The configured sources returned no matching company records.');
  const missingKeys = new Set(missing.map(companyKey));
  const identifiers = input['identifier'] as string[];
  const providerByUrl = new Map<unknown, MatchedCompanySource>();
  const companies = sources.flatMap(source => companyRecords(source).map(record => {
    providerByUrl.set(companyUrl(record), source);
    return record;
  }));
  const provenance = sources.length === 1 ? primary.provenance : { provider: mixedCompanySources, origin: 'mixed',
    providers: sources.map(source => source.source) };
  return {
    actorInput: { ...input, identifier: identifiers.filter(id => !missingKeys.has(companyKey(id))), sourceData: { companies } },
    missingIds: [...new Set(identifiers.filter(id => missingKeys.has(companyKey(id))))],
    source: sources.length === 1 ? primary.source : mixedCompanySources,
    ...(displayOnly ? { displayOnly: true } : {}),
    provenance,
    provenanceForRow: output => {
      const source = providerByUrl.get(companyUrl(output));
      return source?.provenanceForRow?.(output) ?? source?.provenance ?? provenance;
    },
  };
}

export function createAcquisition(experimentalNycJobs: boolean, nycJobsFetch?: typeof fetch,
  community?: CommunityOperatorOptions, communityFetch?: typeof fetch,
  publisherConfig?: { feeds: unknown; fetchFeed?: typeof fetch },
  wikidataConfig?: { contact: string; fetchWikidata?: typeof fetch },
  portfolioConfig?: { approvedUrls: readonly string[]; fetchPublic?: typeof fetch }) {
  const adapters: AcquisitionAdapter[] = experimentalNycJobs ? [{
    id: nycJobsSource, actorId: nycJobsActor,
    input: { type: 'string', enum: [nycJobsSource], title: 'Experimental source provider',
      description: 'NYC Open Data lookup by numeric NYC Job ID.' },
    acquire: input => acquireNycJobs(input, nycJobsFetch),
  }] : [];

  const wikidata = wikidataConfig ? createWikidataCompany(wikidataConfig.contact, wikidataConfig.fetchWikidata) : undefined;
  const wikidataInput = { type: 'string', enum: [wikidataCompanySource], title: 'Wikidata company enrichment' };
  const acquireWiki = (definition: ActorDefinition, input: unknown) =>
    wikidata!(definition.id, validateActorInput(definition, input));
  const independent = publisherFeeds(publisherConfig?.feeds, publisherConfig?.fetchFeed);
  const selectorOnly = (input: unknown): boolean => isRow(input) &&
    !['sourceProvider', 'sourceData', 'sourceHtml'].some(key => Object.hasOwn(input, key));
  const portfolios = portfolioProfiles(portfolioConfig?.approvedUrls ?? [], portfolioConfig?.fetchPublic);
  const hasPortfolioProfiles = (actorId: string) => portfolios.enabled && supportsPortfolioProfile(actorId) && !independent.has(actorId);
  const portfolioForRequest = (actorId: string, input: unknown) => hasPortfolioProfiles(actorId) &&
    selectorOnly(input) && isRow(input) && portfolios.covers(actorId, input);
  const canRouteCompanies = (actorId: string) => wikidata !== undefined && actorId === wikidataCompanyDetailsActor;
  const publisherForRequest = (actorId: string, input: unknown) => {
    if (!selectorOnly(input)) return undefined;
    const publisher = independent.get(actorId);
    if (publisher && canRouteCompanies(actorId) && isRow(input) && Array.isArray(input['identifier']) &&
      !input['identifier'].some(id => publisher.covers(id))) return undefined;
    return publisher;
  };
  const config = communityConfiguration(community);
  const managesRequest = (actorId: string, input: unknown): boolean => community !== undefined &&
    actorId === linkedinCompanyPostsActor && selectorOnly(input) && !independent.has(actorId);

  return {
    adapterFor: (actorId: string) => adapters.find(adapter => adapter.actorId === actorId),
    wikidataFor: (actorId: string) => wikidata && supportsWikidataCompany(actorId) ? wikidataInput : undefined,
    missingSources: (actorId: string) => [
      ...(!wikidata && supportsWikidataCompany(actorId) ? [wikidataCompanySource] : []),
      ...(!independent.has(actorId) && publisherContracts.has(actorId) ? [publisherFeedSource] : []),
    ],
    hasPublisherFeed: (actorId: string) => independent.has(actorId),
    hasPortfolioProfiles,
    portfolioForRequest,
    publisherForRequest,
    linkedinStatus: (actorId: string) => actorId === linkedinCompanyPostsActor ? config : 'ADAPTER_NOT_IMPLEMENTED',
    managesRequest,
    async resolve(definition: ActorDefinition, input: unknown): Promise<(AcquiredSource & { source: string }) | undefined> {
      const actorId = definition.id;
      const publisher = publisherForRequest(actorId, input);
      if (publisher) {
        const validated = validateActorInput(definition, input);
        if (wikidata && canRouteCompanies(actorId)) {
          const identifiers = validated['identifier'] as string[];
          const mapped = identifiers.filter(id => publisher.covers(id));
          const unmapped = identifiers.filter(id => !publisher.covers(id));
          if (unmapped.length) {
            const first = await companyMatches(() => publisher.acquire({ ...validated, identifier: mapped }), publisherFeedSource, mapped);
            const second = await companyMatches(() => wikidata(actorId, { ...validated, identifier: unmapped }), wikidataCompanySource, unmapped);
            const matches = [first.matched, second.matched].filter(match => match !== undefined);
            return combineCompanyMatches(validated, matches, [...first.missingIds, ...second.missingIds], publisher.displayOnly);
          }
        }
        return { ...await publisher.acquire(validated), source: publisherFeedSource };
      }
      if (portfolioForRequest(actorId, input)) {
        return { ...await portfolios.acquire(validateActorInput(definition, input), actorId), source: portfolioProfileSource };
      }
      if (wikidata && supportsWikidataCompany(actorId) && isRow(input)) {
        const { sourceProvider, ...selectors } = input;
        if (sourceProvider === wikidataCompanySource && !selectorOnly(selectors)) {
          throw new ActorError('INVALID_INPUT', 'Choose one source per run.');
        }
        if (sourceProvider === wikidataCompanySource || selectorOnly(input)) {
          return { ...await acquireWiki(definition, selectors), source: wikidataCompanySource };
        }
      }
      if (community && managesRequest(actorId, input)) {
        const validated = validateActorInput(definition, input);
        const acquired = await acquireLinkedInCompanyPosts(validated, community, communityFetch);
        return { ...acquired, displayOnly: true, source: linkedinCommunitySource };
      }
      if (!isRow(input) || !Object.hasOwn(input, 'sourceProvider')) return undefined;
      const adapter = adapters.find(entry => entry.actorId === actorId && entry.id === input['sourceProvider']);
      if (!adapter) throw new ActorError('INVALID_INPUT', 'The selected source is unavailable for this Actor.');
      return { ...await adapter.acquire(input), source: adapter.id };
    },
  };
}

export type Acquisition = ReturnType<typeof createAcquisition>;
