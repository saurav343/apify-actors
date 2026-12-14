import type { ActorDefinition } from '@linkedin-actors/core';
import { isRow } from '@linkedin-actors/core';
import { linkedinCapabilities, type Acquisition } from './acquisition.ts';
import { linkedinCommunitySource } from './linkedin-community.ts';
import { definition as actor1 } from '../../../actors/01-profile-detail/actor.ts';
import { definition as actor2 } from '../../../actors/02-company-detail/actor.ts';
import { definition as actor3 } from '../../../actors/03-profile-search/actor.ts';
import { definition as actor4 } from '../../../actors/04-company-search/actor.ts';
import { definition as actor5 } from '../../../actors/05-profile-batch/actor.ts';
import { definition as actor6 } from '../../../actors/06-profile-full-sections/actor.ts';
import { definition as actor7 } from '../../../actors/07-company-employees/actor.ts';
import { definition as actor8 } from '../../../actors/08-company-posts-batch/actor.ts';
import { definition as actor9 } from '../../../actors/09-profile-posts/actor.ts';
import { definition as actor10 } from '../../../actors/10-mass-profile-posts/actor.ts';
import { definition as actor11 } from '../../../actors/11-posts-search/actor.ts';
import { definition as actor12 } from '../../../actors/12-company-posts/actor.ts';
import { definition as actor13 } from '../../../actors/13-post-detail/actor.ts';
import { definition as actor14 } from '../../../actors/14-jobs-search/actor.ts';
import { definition as actor15 } from '../../../actors/15-job-detail/actor.ts';
import { definition as actor16 } from '../../../actors/16-profile-reactions/actor.ts';
import { definition as actor17 } from '../../../actors/17-post-reactions/actor.ts';
import { definition as actor18 } from '../../../actors/18-profile-comments/actor.ts';
import { definition as actor19 } from '../../../actors/19-post-engagements/actor.ts';
import { definition as actor20 } from '../../../actors/20-post-reshares/actor.ts';
import { publisherFeedSource } from './publisher-feed.ts';
import { wikidataCompanySource } from './wikidata-company.ts';
import { portfolioProfileSource } from './portfolio-profile.ts';

export const definitions: ReadonlyMap<string, ActorDefinition> = new Map(
  [actor1, actor2, actor3, actor4, actor5, actor6, actor7, actor8, actor9, actor10, actor11, actor12, actor13, actor14, actor15, actor16, actor17, actor18, actor19, actor20].map(definition => [definition.id, definition]),
);

export function summarize(definition: ActorDefinition, acquisition: Acquisition) {
  const adapter = acquisition.adapterFor(definition.id);
  const linkedinStatus = acquisition.linkedinStatus(definition.id);
  const configured = linkedinStatus === 'CONFIGURED_UNVERIFIED';
  const hasPublisherFeed = acquisition.hasPublisherFeed(definition.id);
  const hasPortfolio = acquisition.hasPortfolioProfiles(definition.id);
  const missingSources = acquisition.missingSources(definition.id);
  return {
    id: definition.id,
    title: definition.inputSchema['title'],
    description: definition.inputSchema['description'],
    sourceModes: ['authorized_json', ...(definition.allowProfileHtml ? ['authorized_profile_html'] : []),
      ...(adapter ? [adapter.id] : []), ...(configured ? [linkedinCommunitySource] : []), ...(hasPublisherFeed ? [publisherFeedSource] : []),
      ...(hasPortfolio ? [portfolioProfileSource] : []),
      ...(acquisition.wikidataFor(definition.id) ? [wikidataCompanySource] : [])],
    ...(missingSources.length ? { unconfiguredSources: missingSources } : {}),
    linkedinCapability: linkedinCapabilities[definition.id],
    liveAcquisition: configured || hasPublisherFeed || hasPortfolio ? 'CONFIGURED_UNVERIFIED' : 'BLOCKED',
    linkedinStatus,
  };
}

export function apiSchemas(definition: ActorDefinition, acquisition: Acquisition) {
  const { inputSchema, outputSchema } = definition;
  const providerInput = acquisition.adapterFor(definition.id)?.input ?? acquisition.wikidataFor(definition.id);
  if (!providerInput && acquisition.linkedinStatus(definition.id) !== 'CONFIGURED_UNVERIFIED' &&
      !acquisition.hasPublisherFeed(definition.id) && !acquisition.hasPortfolioProfiles(definition.id)) {
    return { inputSchema, outputSchema };
  }
  return {
    inputSchema: providerInput ? { ...inputSchema, properties: { ...(isRow(inputSchema['properties']) ? inputSchema['properties'] : {}),
      sourceProvider: providerInput } } : inputSchema,
    outputSchema: { ...outputSchema, properties: { ...(isRow(outputSchema['properties']) ? outputSchema['properties'] : {}),
      source_provenance: { type: 'object', description: 'Data source and retrieval details.' } } },
  };
}
