import { analyzeDom, cleanText, computeStableSelector, queryAll, selectMainContentRoot } from './dom-analyzer.ts';
import { detectRepeatedLists, detectTables } from './list-table-detector.ts';
import { extractStructuredMetadata } from './metadata.ts';
import { extractNestedSections } from './nested-processor.ts';
import { actorTargetCollection, applyRecipe, matchRecipe } from './recipes.ts';
import { detectSemanticFields } from './semantic-detector.ts';
import type {
  DomDocumentLike,
  ExtractOptions,
  ExtractedPageResult,
  FieldProvenance,
} from './types.ts';

function stringVal(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function isLinkedInHostUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === 'linkedin.com' || host.endsWith('.linkedin.com');
  } catch {
    return false;
  }
}

function profileSlugFromUrl(url: string): string | undefined {
  try {
    const pathname = new URL(url).pathname.replace(/\/+$/u, '');
    const match = /^\/controlled\/profiles\/([^/]+)$/u.exec(pathname);
    return match?.[1] ? decodeURIComponent(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

function wikidataIdFromUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() !== 'www.wikidata.org') return undefined;
    const match = /^\/wiki\/(Q\d+)$/iu.exec(parsed.pathname);
    return match?.[1] ? `wikidata:${match[1].toUpperCase()}` : undefined;
  } catch {
    return undefined;
  }
}

function buildInputAttribution(actorId: string, input: Record<string, unknown> | undefined, url: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const urlProfileSlug = profileSlugFromUrl(url);
  const wdId = wikidataIdFromUrl(url);
  if (urlProfileSlug) {
    out['username'] = urlProfileSlug;
  } else if (wdId) {
    if (actorId === '02-company-detail') out['company_identifier'] = wdId;
    else out['username'] = wdId;
  }
  if (!input) return out;
  if (!out['username'] && typeof input['username'] === 'string' && input['username'].trim()) {
    out['username'] = input['username'].trim();
  }
  if (!out['username'] && Array.isArray(input['usernames']) && input['usernames'].length === 1 && typeof input['usernames'][0] === 'string' && input['usernames'][0].trim()) {
    out['username'] = input['usernames'][0].trim();
  }
  if (typeof input['company_name'] === 'string' && input['company_name'].trim()) {
    out['company_identifier'] = input['company_name'].trim();
  }
  if (typeof input['identifier'] === 'string' && input['identifier'].trim()) {
    out['company_identifier'] = input['identifier'].trim();
  }
  if (Array.isArray(input['identifier']) && typeof input['identifier'][0] === 'string' && input['identifier'][0].trim()) {
    out['company_identifier'] = input['identifier'][0].trim();
  }
  if (typeof input['job_id'] === 'string' && input['job_id'].trim()) {
    out['job_id'] = input['job_id'].trim();
  }
  if (Array.isArray(input['job_id']) && typeof input['job_id'][0] === 'string' && input['job_id'][0].trim()) {
    out['job_id'] = input['job_id'][0].trim();
  }
  if (Array.isArray(input['post_urls']) && typeof input['post_urls'][0] === 'string') {
    out['post_id'] = input['post_urls'][0];
  }
  if (Array.isArray(input['postIds']) && typeof input['postIds'][0] === 'string') {
    out['post_id'] = input['postIds'][0];
  }
  if (typeof input['post_url'] === 'string' && input['post_url'].trim()) {
    out['post_id'] = input['post_url'].trim();
  }
  if ((actorId === '01-profile-detail' || actorId === '05-profile-batch' || actorId === '06-profile-full-sections') && !out['username']) {
    out['username'] = url.split('/').filter(Boolean).at(-1) ?? 'controlled-profile';
  }
  return out;
}

function mapSingleProfileRecord(
  primary: Record<string, unknown>,
  sections: Record<string, Record<string, unknown>[]>,
  url: string,
  attribution: Record<string, unknown>,
): Record<string, unknown> {
  const fullname = stringVal(primary['fullname']) ?? stringVal(primary['primary_heading']) ?? stringVal(primary['og_title']);
  const nameParts = fullname ? fullname.split(/\s+/u) : [];
  const firstName = stringVal(primary['first_name']) ?? nameParts[0];
  const lastName = stringVal(primary['last_name']) ?? (nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined);
  const pubId = stringVal(primary['public_identifier']) ?? stringVal(attribution['username']);
  const locText = stringVal(primary['location_text']);
  const candidateUrl = stringVal(primary['canonical_url']) ?? url;

  const experiences = sections['experience']?.length
    ? sections['experience']
    : Array.isArray(primary['experience_list'])
      ? primary['experience_list']
      : undefined;
  const educations = sections['education']?.length
    ? sections['education']
    : Array.isArray(primary['education_list'])
      ? primary['education_list']
      : undefined;

  return {
    ...(pubId ? { username: pubId, public_identifier: pubId } : {}),
    ...(fullname ? { fullname } : {}),
    ...(firstName ? { first_name: firstName } : {}),
    ...(lastName ? { last_name: lastName } : {}),
    ...(stringVal(primary['headline']) ? { headline: stringVal(primary['headline']) } : {}),
    ...(stringVal(primary['about']) || stringVal(primary['og_description']) ? { about: stringVal(primary['about']) ?? stringVal(primary['og_description']) } : {}),
    ...(locText ? { location: { full: locText, ...(stringVal(primary['country']) ? { country: stringVal(primary['country']) } : {}) } } : {}),
    ...(isLinkedInHostUrl(candidateUrl) ? { profile_url: candidateUrl } : { source_url: candidateUrl }),
    ...(stringVal(primary['profile_picture_url']) ? { profile_picture_url: stringVal(primary['profile_picture_url']) } : {}),
    ...(primary['follower_count'] !== undefined ? { follower_count: primary['follower_count'] } : {}),
    ...(primary['connection_count'] !== undefined ? { connection_count: primary['connection_count'] } : {}),
    ...(stringVal(primary['company']) ? { current_company: stringVal(primary['company']) } : {}),
    ...(Array.isArray(primary['skills']) ? { top_skills: primary['skills'], skills: primary['skills'] } : {}),
    ...(experiences ? { experience: experiences } : {}),
    ...(educations ? { education: educations } : {}),
    ...(sections['projects'] ? { projects: sections['projects'] } : {}),
    ...(sections['certifications'] ? { certifications: sections['certifications'] } : {}),
    ...(sections['languages'] ? { languages: sections['languages'] } : {}),
    ...primary,
  };
}

function mapSingleCompanyRecord(
  primary: Record<string, unknown>,
  url: string,
  attribution: Record<string, unknown>,
): Record<string, unknown> {
  const companyId = stringVal(attribution['company_identifier']) ?? stringVal(primary['public_identifier']);
  const name = stringVal(primary['company_name']) ?? stringVal(primary['fullname']) ?? stringVal(primary['primary_heading']) ?? stringVal(primary['og_title']);
  const description = stringVal(primary['about']) ?? stringVal(primary['og_description']) ?? stringVal(primary['meta_description']);
  const candidateUrl = stringVal(primary['canonical_url']) ?? url;
  const hqCity = stringVal(primary['location_text']);
  const hqCountry = stringVal(primary['country']);
  const headquartersObj = hqCity || hqCountry
    ? { ...(hqCity ? { city: hqCity } : {}), ...(hqCountry ? { country: hqCountry } : {}) }
    : undefined;
  return {
    ...(companyId ? { company_identifier: companyId, universal_name: companyId, public_identifier: companyId, slug: companyId } : {}),
    ...(name ? { name, company_name: name } : {}),
    ...(stringVal(primary['headline']) ? { tagline: stringVal(primary['headline']) } : {}),
    ...(description ? { description } : {}),
    ...(stringVal(primary['industry']) ? { industry: stringVal(primary['industry']) } : {}),
    ...(Array.isArray(primary['industries']) ? { industries: primary['industries'] } : {}),
    ...(stringVal(primary['website']) ? { website: stringVal(primary['website']) } : {}),
    ...(stringVal(primary['logo_url']) ? { logo_url: stringVal(primary['logo_url']) } : {}),
    ...(hqCity ? { headquarters: hqCity } : {}),
    ...(headquartersObj ? { locations: { headquarters: headquartersObj } } : {}),
    ...(primary['employee_count'] !== undefined ? { staffCount: primary['employee_count'], employee_count: primary['employee_count'] } : {}),
    ...(primary['follower_count'] !== undefined ? { followerCount: primary['follower_count'], follower_count: primary['follower_count'] } : {}),
    ...(primary['founded_year'] !== undefined ? { founded_year: primary['founded_year'] } : {}),
    ...(primary['founded'] !== undefined ? { founded: primary['founded'] } : {}),
    ...(isLinkedInHostUrl(candidateUrl) ? { company_url: candidateUrl } : { source_url: candidateUrl }),
    ...primary,
  };
}

function mapSingleJobRecord(
  primary: Record<string, unknown>,
  url: string,
  attribution: Record<string, unknown>,
): Record<string, unknown> {
  const jobId = stringVal(attribution['job_id']) ?? url.split('/').filter(Boolean).at(-1);
  const title = stringVal(primary['title']) ?? stringVal(primary['primary_heading']);
  const candidateUrl = stringVal(primary['canonical_url']) ?? url;
  return {
    ...(jobId ? { job_id: jobId, id: jobId } : {}),
    ...(title ? { title, job_title: title } : {}),
    ...(stringVal(primary['company']) ?? stringVal(primary['company_name'])
      ? { company: stringVal(primary['company']) ?? stringVal(primary['company_name']) }
      : {}),
    ...(stringVal(primary['location_text']) ? { location: stringVal(primary['location_text']) } : {}),
    ...(stringVal(primary['employment_type']) ? { employment_type: stringVal(primary['employment_type']) } : {}),
    ...(stringVal(primary['salary']) ? { salary: stringVal(primary['salary']) } : {}),
    ...(stringVal(primary['posted_at']) ? { posted_at: stringVal(primary['posted_at']) } : {}),
    ...(stringVal(primary['about']) ? { description: stringVal(primary['about']) } : {}),
    ...(isLinkedInHostUrl(candidateUrl) ? { job_url: candidateUrl } : { source_url: candidateUrl }),
    ...primary,
  };
}

function mapSinglePostRecord(
  primary: Record<string, unknown>,
  url: string,
  attribution: Record<string, unknown>,
): Record<string, unknown> {
  const postId = stringVal(attribution['post_id']) ?? url.split('/').filter(Boolean).at(-1);
  const candidateUrl = stringVal(primary['canonical_url']) ?? url;
  return {
    ...(postId ? { post_id: postId, id: postId, urn: postId } : {}),
    ...(stringVal(primary['about']) ? { text: stringVal(primary['about']) } : {}),
    ...(stringVal(primary['fullname']) ? { author: { name: stringVal(primary['fullname']) } } : {}),
    ...(stringVal(primary['posted_at']) ? { posted_at: stringVal(primary['posted_at']) } : {}),
    ...(primary['likes_count'] !== undefined ? { likes: primary['likes_count'] } : {}),
    ...(primary['comments_count'] !== undefined ? { comments_count: primary['comments_count'] } : {}),
    ...(primary['reshares_count'] !== undefined ? { reshares_count: primary['reshares_count'] } : {}),
    ...(isLinkedInHostUrl(candidateUrl) ? { post_url: candidateUrl } : { source_url: candidateUrl }),
    ...primary,
  };
}

export async function extractFromDocument(
  doc: DomDocumentLike,
  options: ExtractOptions,
): Promise<ExtractedPageResult> {
  const extractedAt = options.now?.() ?? new Date().toISOString();
  const warnings: string[] = [];
  const domAnalysis = analyzeDom(doc);
  const { root: mainRoot } = selectMainContentRoot(doc);
  const metadata = extractStructuredMetadata(doc);

  const matchedRecipe = options.recipes?.length
    ? matchRecipe(options.recipes, options.url, options.actorId)
    : undefined;

  const semantic = detectSemanticFields(doc, mainRoot, metadata, options.url, extractedAt);
  const lists = detectRepeatedLists(doc, mainRoot);
  const tables = detectTables(doc, mainRoot);
  const sections = extractNestedSections(doc, mainRoot, lists);

  const fieldProvenance: Record<string, FieldProvenance> = { ...semantic.provenance };
  const primaryEntity: Record<string, unknown> = { ...semantic.values };
  let recipeRecords: Record<string, unknown>[] = [];

  if (matchedRecipe) {
    const recipeResult = applyRecipe(doc, matchedRecipe, options.url, extractedAt);
    recipeRecords = recipeResult.records;
    Object.assign(fieldProvenance, recipeResult.provenance);
    if (matchedRecipe.mode === 'single' && recipeRecords[0]) {
      Object.assign(primaryEntity, recipeRecords[0]);
    }
  }

  // Optional local AI-assisted fallback ONLY when enabled & key fields are missing
  if (options.aiMapper && mainRoot) {
    const desired = ['fullname', 'headline', 'about', 'location_text'].filter(f => primaryEntity[f] === undefined);
    if (desired.length) {
      const snippets = queryAll(mainRoot, 'h1, h2, p, li, span')
        .map(el => ({ selector: computeStableSelector(el), text: cleanText(el.textContent) }))
        .filter(s => s.text.length >= 3 && s.text.length <= 280)
        .slice(0, 15);
      const aiHits = await options.aiMapper.mapFields({
        actorId: options.actorId,
        url: options.url,
        title: domAnalysis.title,
        targetFields: desired,
        snippets,
      });
      for (const [k, hit] of Object.entries(aiHits)) {
        if (hit.value !== undefined && primaryEntity[k] === undefined) {
          primaryEntity[k] = hit.value;
          fieldProvenance[k] = {
            fieldPath: k,
            strategy: 'local_ai',
            ...(hit.selector ? { selector: hit.selector } : {}),
            confidence: hit.confidence ?? 0.65,
            rawSample: String(hit.value).slice(0, 140),
            sourceUrl: options.url,
            extractedAt,
          };
        }
      }
    }
  }

  const target = actorTargetCollection(options.actorId);
  const attribution = buildInputAttribution(options.actorId, options.input, options.url);
  let records: Record<string, unknown>[] = [];

  // Single-entity pages opened by batch/section Actors (e.g., 05-profile-batch iterating individual profile tabs)
  // must extract as single entity records rather than falling back to work-experience lists.
  const isSingleProfilePage =
    target.collection === 'profiles' &&
    !sections['profiles']?.length &&
    (domAnalysis.mainSelector === '#profile-root' ||
      Boolean(primaryEntity['fullname']) ||
      metadata.jsonLd.some(j => String(j['@type'] ?? '').toLowerCase().includes('person')));
  const isSingleCompanyPage =
    target.collection === 'companies' &&
    !sections['companies']?.length &&
    (domAnalysis.mainSelector === '#company-root' ||
      Boolean(primaryEntity['company_name']) ||
      metadata.jsonLd.some(j => String(j['@type'] ?? '').toLowerCase().includes('organization')));

  if (matchedRecipe?.mode === 'list' && recipeRecords.length) {
    records = recipeRecords.map(rec => ({ ...attribution, ...rec }));
  } else if (target.mode === 'single' || isSingleProfilePage || isSingleCompanyPage) {
    if (target.collection === 'profiles') {
      records = [mapSingleProfileRecord(primaryEntity, sections, options.url, attribution)];
    } else if (target.collection === 'companies') {
      records = [mapSingleCompanyRecord(primaryEntity, options.url, attribution)];
    } else if (target.collection === 'jobs') {
      records = [mapSingleJobRecord(primaryEntity, options.url, attribution)];
    } else {
      records = [mapSinglePostRecord(primaryEntity, options.url, attribution)];
    }
  } else {
    // List mode: prefer structured nested section matching target collection -> repeated list -> table rows
    const sectionItems = sections[target.collection];
    if (sectionItems?.length) {
      records = sectionItems.map(item => {
        const mapped: Record<string, unknown> = { ...attribution, ...item };
        if (target.collection === 'employees') {
          if (typeof mapped['fullname'] === 'string') {
            mapped['full_name'] = mapped['fullname'];
            mapped['name'] = mapped['fullname'];
          }
          const compId = stringVal(mapped['company_identifier']) ?? stringVal(mapped['company']);
          if (compId) {
            mapped['company_id'] = compId;
            mapped['company_name'] = compId;
            mapped['company_slug'] = compId;
          }
          if (!mapped['job_title'] && typeof mapped['headline'] === 'string') {
            mapped['job_title'] = mapped['headline'];
          }
        }
        if (target.collection === 'posts') {
          const uname = stringVal(mapped['username']);
          const compId = stringVal(mapped['company_identifier']) ?? stringVal(attribution['company_identifier']);
          if (uname) mapped['profile_username'] = uname;
          if (compId) {
            mapped['company_id'] = compId;
            mapped['company_name'] = compId;
            mapped['company_slug'] = compId;
          }
          if (typeof mapped['author'] === 'string') {
            mapped['author'] = {
              name: mapped['author'],
              ...(uname ? { username: uname } : {}),
            };
          }
        }
        if (target.collection === 'reactions') {
          if (typeof mapped['reactor_name'] === 'string') {
            const uname = stringVal(mapped['username']);
            mapped['reactor'] = {
              name: mapped['reactor_name'],
              ...(uname ? { username: uname, public_identifier: uname, profile_url: `https://www.linkedin.com/in/${uname}/` } : {}),
            };
          }
          if (typeof mapped['post_id'] === 'string' && !mapped['post']) {
            mapped['post'] = { id: mapped['post_id'] };
          }
        }
        if (target.collection === 'reshares') {
          if (typeof mapped['author'] === 'string') mapped['resharer'] = { name: mapped['author'] };
          if (typeof mapped['post_id'] === 'string' && !mapped['post']) mapped['post'] = { id: mapped['post_id'] };
        }
        if (target.collection === 'comments') {
          if (typeof mapped['author'] === 'string') {
            const uname = stringVal(mapped['username']);
            mapped['author'] = {
              name: mapped['author'],
              ...(uname ? { username: uname, public_identifier: uname, profile_url: `https://www.linkedin.com/in/${uname}/` } : {}),
            };
          }
          if (typeof mapped['post_id'] === 'string' && !mapped['post']) mapped['post'] = { id: mapped['post_id'] };
          if (Array.isArray(mapped['replies'])) {
            mapped['replies'] = (mapped['replies'] as Record<string, unknown>[]).map(rep => ({
              ...attribution,
              ...rep,
              ...(typeof mapped['post_id'] === 'string' && !rep['post'] ? { post: { id: mapped['post_id'] } } : {}),
              ...(typeof rep['author'] === 'string' ? { author: { name: rep['author'] } } : {}),
            }));
          }
        }
        return mapped;
      });
    } else if (lists.length) {
      const bestList = lists[0]!;
      records = bestList.items.map(item => ({
        ...attribution,
        ...item.fields,
        ...(item.title && !item.fields['title'] && !item.fields['fullname'] && !item.fields['name']
          ? { title: item.title, fullname: item.title, name: item.title }
          : {}),
        ...(item.subtitle ? { subtitle: item.subtitle, headline: item.subtitle, company: item.subtitle } : {}),
        ...(item.description ? { description: item.description, text: item.description } : {}),
        ...(item.url ? { url: item.url } : {}),
        ...(item.date ? { date: item.date, posted_at: item.date } : {}),
      }));
    } else if (tables.length) {
      records = tables[0]!.rows.map(r => ({ ...attribution, ...r }));
    } else {
      warnings.push(`No list items or table rows detected for collection "${target.collection}".`);
    }
  }

  return {
    url: options.url,
    extractedAt,
    ...(matchedRecipe ? { recipeId: matchedRecipe.id } : {}),
    domAnalysis,
    metadata,
    primaryEntity,
    lists,
    tables,
    fieldProvenance,
    collection: target.collection,
    collectionPayload: {
      [target.collection]: records,
    },
    warnings,
  };
}
