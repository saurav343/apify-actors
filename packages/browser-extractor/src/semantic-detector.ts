import { cleanText, computeStableSelector, queryAll, walkElements } from './dom-analyzer.ts';
import type { DomDocumentLike, DomElementLike, FieldProvenance, StructuredMetadataResult } from './types.ts';

export interface SemanticFieldHit {
  field: string;
  value: unknown;
  selector?: string;
  strategy: 'structured_metadata' | 'semantic_dom';
  confidence: number;
  rawSample: string;
}

const KEY_ALIASES: [RegExp, string][] = [
  [/^(full[_\s-]?name|name|person[_\s-]?name|candidate[_\s-]?name)$/iu, 'fullname'],
  [/^(first[_\s-]?name|given[_\s-]?name)$/iu, 'first_name'],
  [/^(last[_\s-]?name|family[_\s-]?name|surname)$/iu, 'last_name'],
  [/^(headline|job[_\s-]?title|role|subtitle|tagline|position)$/iu, 'headline'],
  [/^(about|summary|bio|description|overview)$/iu, 'about'],
  [/^(location|city|address|place|headquarters|hq)$/iu, 'location_text'],
  [/^(country|country[_\s-]?code)$/iu, 'country'],
  [/^(company|company[_\s-]?name|organization|employer)$/iu, 'company'],
  [/^(industry|sector)$/iu, 'industry'],
  [/^(website|company[_\s-]?website|homepage)$/iu, 'website'],
  [/^(followers?|follower[_\s-]?count)$/iu, 'follower_count'],
  [/^(connections?|connection[_\s-]?count)$/iu, 'connection_count'],
  [/^(employees?|employee[_\s-]?count|size|company[_\s-]?size|staff)$/iu, 'employee_count'],
  [/^(founded|founded[_\s-]?year)$/iu, 'founded'],
  [/^(email|contact[_\s-]?email)$/iu, 'email'],
  [/^(public[_\s-]?identifier|username|handle|slug|company[_\s-]?id)$/iu, 'public_identifier'],
  [/^(skills?|top[_\s-]?skills)$/iu, 'skills'],
  [/^(salary|compensation)$/iu, 'salary'],
  [/^(employment[_\s-]?type|job[_\s-]?type|work[_\s-]?mode)$/iu, 'employment_type'],
  [/^(posted[_\s-]?at|date[_\s-]?posted|published[_\s-]?at|created[_\s-]?at)$/iu, 'posted_at'],
  [/^(likes?|reaction[_\s-]?count|reactions[_\s-]?count)$/iu, 'likes_count'],
  [/^(comments?[_\s-]?count)$/iu, 'comments_count'],
  [/^(reshares?[_\s-]?count|reposts?[_\s-]?count|shares?)$/iu, 'reshares_count'],
];

function canonicalKey(raw: string): string | undefined {
  const normalized = cleanText(raw).replace(/:$/u, '');
  if (!normalized || normalized.length > 50) return undefined;
  for (const [pattern, mapped] of KEY_ALIASES) {
    if (pattern.test(normalized)) return mapped;
  }
  return undefined;
}

function parseNumericMetric(text: string): number | undefined {
  const match = /([\d,.]+)\s*([kKmM])?/u.exec(text);
  if (!match?.[1]) return undefined;
  const num = Number(match[1].replace(/,/gu, ''));
  if (!Number.isFinite(num)) return undefined;
  const suffix = match[2]?.toLowerCase();
  if (suffix === 'k') return Math.round(num * 1000);
  if (suffix === 'm') return Math.round(num * 1_000_000);
  return Math.round(num);
}

function normalizeMediaUrl(raw: string | undefined, baseUrl: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const resolved = new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed, baseUrl);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.href : undefined;
  } catch {
    return undefined;
  }
}

function detectWikibaseFields(
  doc: DomDocumentLike,
  scope: DomElementLike,
  sourceUrl: string,
  recordHit: (hit: SemanticFieldHit) => void,
): void {
  const titleLabel = queryAll(doc, '#firstHeading .wikibase-title-label, .wikibase-title-label')[0];
  const labelText = cleanText(titleLabel?.textContent);
  if (labelText) {
    recordHit({
      field: 'company_name',
      value: labelText,
      selector: '#firstHeading .wikibase-title-label',
      strategy: 'semantic_dom',
      confidence: 0.95,
      rawSample: labelText,
    });
    recordHit({
      field: 'fullname',
      value: labelText,
      selector: '#firstHeading .wikibase-title-label',
      strategy: 'semantic_dom',
      confidence: 0.95,
      rawSample: labelText,
    });
  }

  const descNode = queryAll(doc, '.wikibase-entitytermsview-heading-description')[0];
  const descText = cleanText(descNode?.textContent);
  if (descText) {
    recordHit({
      field: 'about',
      value: descText,
      selector: '.wikibase-entitytermsview-heading-description',
      strategy: 'semantic_dom',
      confidence: 0.91,
      rawSample: descText.slice(0, 140),
    });
  }

  const stmtValues = (pid: string): string[] => {
    const nodes = queryAll(scope, `#${pid} .wikibase-statementview-mainsnak .wikibase-snakview-value`);
    const out: string[] = [];
    for (const node of nodes) {
      const txt = cleanText(node.textContent);
      if (txt && !out.includes(txt)) out.push(txt);
    }
    return out;
  };

  const websiteLink = queryAll(scope, '#P856 .wikibase-statementview-mainsnak .wikibase-snakview-value a[href]')[0];
  const websiteHref = websiteLink?.getAttribute('href') ?? stmtValues('P856')[0];
  const cleanSite = normalizeMediaUrl(websiteHref, sourceUrl);
  if (cleanSite) {
    recordHit({
      field: 'website',
      value: cleanSite,
      selector: '#P856 .wikibase-snakview-value a',
      strategy: 'semantic_dom',
      confidence: 0.92,
      rawSample: cleanSite,
    });
  }

  const inception = stmtValues('P571')[0];
  if (inception) {
    const yearMatch = /\b(\d{4})\b/u.exec(inception);
    const yr = yearMatch?.[1] ? Number(yearMatch[1]) : undefined;
    recordHit({
      field: 'founded',
      value: yr ?? inception,
      selector: '#P571 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.9,
      rawSample: inception,
    });
    if (yr) {
      recordHit({
        field: 'founded_year',
        value: yr,
        selector: '#P571 .wikibase-snakview-value',
        strategy: 'semantic_dom',
        confidence: 0.92,
        rawSample: inception,
      });
    }
  }

  const industries = stmtValues('P452');
  if (industries.length) {
    recordHit({
      field: 'industry',
      value: industries[0]!,
      selector: '#P452 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.9,
      rawSample: industries[0]!,
    });
    recordHit({
      field: 'industries',
      value: industries.slice(0, 10),
      selector: '#P452 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.91,
      rawSample: industries.slice(0, 4).join(', '),
    });
  }

  const hq = stmtValues('P159')[0];
  if (hq) {
    recordHit({
      field: 'location_text',
      value: hq,
      selector: '#P159 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.9,
      rawSample: hq,
    });
  }

  const country = stmtValues('P17')[0] ?? stmtValues('P27')[0];
  if (country) {
    recordHit({
      field: 'country',
      value: country,
      selector: '#P17 .wikibase-snakview-value, #P27 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.88,
      rawSample: country,
    });
    if (!hq) {
      const birthPlace = stmtValues('P19')[0];
      recordHit({
        field: 'location_text',
        value: birthPlace ? `${birthPlace}, ${country}` : country,
        selector: '#P19 .wikibase-snakview-value, #P27 .wikibase-snakview-value',
        strategy: 'semantic_dom',
        confidence: 0.85,
        rawSample: birthPlace ? `${birthPlace}, ${country}` : country,
      });
    }
  }

  const empRaw = stmtValues('P1128')[0];
  const empNum = empRaw ? parseNumericMetric(empRaw) : undefined;
  if (empNum !== undefined) {
    recordHit({
      field: 'employee_count',
      value: empNum,
      selector: '#P1128 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.9,
      rawSample: empRaw!,
    });
  }

  const logoImg = queryAll(scope, '#P154 .wikibase-statementview-mainsnak .wikibase-snakview-value img')[0];
  const cleanLogo = normalizeMediaUrl(logoImg?.getAttribute('src') ?? undefined, sourceUrl);
  if (cleanLogo) {
    recordHit({
      field: 'logo_url',
      value: cleanLogo,
      selector: '#P154 .wikibase-snakview-value img',
      strategy: 'semantic_dom',
      confidence: 0.88,
      rawSample: cleanLogo.slice(0, 140),
    });
  }

  const portraitImg = queryAll(scope, '#P18 .wikibase-statementview-mainsnak .wikibase-snakview-value img')[0];
  const cleanPortrait = normalizeMediaUrl(portraitImg?.getAttribute('src') ?? undefined, sourceUrl);
  if (cleanPortrait) {
    recordHit({
      field: 'profile_picture_url',
      value: cleanPortrait,
      selector: '#P18 .wikibase-snakview-value img',
      strategy: 'semantic_dom',
      confidence: 0.88,
      rawSample: cleanPortrait.slice(0, 140),
    });
  }

  const occupations = stmtValues('P106');
  if (occupations.length) {
    const joined = occupations.slice(0, 4).join(', ');
    recordHit({
      field: 'headline',
      value: joined,
      selector: '#P106 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.88,
      rawSample: joined.slice(0, 140),
    });
  }

  const employers = stmtValues('P108');
  if (employers.length) {
    recordHit({
      field: 'company',
      value: employers[0]!,
      selector: '#P108 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.88,
      rawSample: employers[0]!,
    });
    recordHit({
      field: 'experience_list',
      value: employers.slice(0, 10).map(emp => ({
        company: emp,
        title: occupations[0] ?? 'Affiliated Role (Wikidata P108)',
      })),
      selector: '#P108 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.86,
      rawSample: employers.slice(0, 4).join(', '),
    });
  }

  const schools = stmtValues('P69');
  if (schools.length) {
    recordHit({
      field: 'education_list',
      value: schools.slice(0, 10).map(school => ({ school })),
      selector: '#P69 .wikibase-snakview-value',
      strategy: 'semantic_dom',
      confidence: 0.86,
      rawSample: schools.slice(0, 4).join(', '),
    });
  }
}

export function detectSemanticFields(
  doc: DomDocumentLike,
  mainRoot: DomElementLike | null,
  metadata: StructuredMetadataResult,
  sourceUrl: string,
  extractedAt: string,
): { values: Record<string, unknown>; provenance: Record<string, FieldProvenance> } {
  const hits = new Map<string, SemanticFieldHit>();

  const recordHit = (hit: SemanticFieldHit) => {
    const existing = hits.get(hit.field);
    if (!existing || hit.confidence > existing.confidence) {
      hits.set(hit.field, hit);
    }
  };

  // 1. Structured metadata (JSON-LD -> OpenGraph -> Meta)
  for (const item of metadata.jsonLd) {
    const type = String(item['@type'] ?? '').toLowerCase();
    if (typeof item['name'] === 'string') {
      recordHit({
        field: type.includes('job') ? 'title' : type.includes('organization') ? 'company_name' : 'fullname',
        value: item['name'],
        strategy: 'structured_metadata',
        confidence: 0.94,
        rawSample: item['name'],
      });
    }
    if (typeof item['jobTitle'] === 'string') {
      recordHit({ field: 'headline', value: item['jobTitle'], strategy: 'structured_metadata', confidence: 0.92, rawSample: item['jobTitle'] });
    }
    if (typeof item['description'] === 'string') {
      recordHit({ field: 'about', value: item['description'], strategy: 'structured_metadata', confidence: 0.88, rawSample: item['description'] });
    }
    if (typeof item['url'] === 'string') {
      recordHit({ field: 'canonical_url', value: item['url'], strategy: 'structured_metadata', confidence: 0.9, rawSample: item['url'] });
    }
    if (typeof item['image'] === 'string') {
      recordHit({ field: 'profile_picture_url', value: item['image'], strategy: 'structured_metadata', confidence: 0.86, rawSample: item['image'] });
    }
    if (typeof item['employmentType'] === 'string') {
      recordHit({ field: 'employment_type', value: item['employmentType'], strategy: 'structured_metadata', confidence: 0.92, rawSample: item['employmentType'] });
    }
    if (typeof item['datePosted'] === 'string') {
      recordHit({ field: 'posted_at', value: item['datePosted'], strategy: 'structured_metadata', confidence: 0.92, rawSample: item['datePosted'] });
    }
  }

  if (metadata.openGraph['title']) {
    recordHit({ field: 'og_title', value: metadata.openGraph['title'], strategy: 'structured_metadata', confidence: 0.72, rawSample: metadata.openGraph['title'] });
  }
  if (metadata.openGraph['description']) {
    recordHit({ field: 'og_description', value: metadata.openGraph['description'], strategy: 'structured_metadata', confidence: 0.7, rawSample: metadata.openGraph['description'] });
  }
  if (metadata.meta['description']) {
    recordHit({ field: 'meta_description', value: metadata.meta['description'], strategy: 'structured_metadata', confidence: 0.72, rawSample: metadata.meta['description'] });
  }
  if (metadata.canonicalUrl) {
    recordHit({ field: 'canonical_url', value: metadata.canonicalUrl, strategy: 'structured_metadata', confidence: 0.9, rawSample: metadata.canonicalUrl });
  }

  // 2. Semantic DOM landmarks & explicit attributes
  const scope = mainRoot ?? doc.body;
  if (scope) {
    const h1 = queryAll(scope, 'h1')[0];
    if (h1) {
      const h1Text = cleanText(h1.textContent);
      if (h1Text) {
        recordHit({
          field: 'primary_heading',
          value: h1Text,
          selector: computeStableSelector(h1),
          strategy: 'semantic_dom',
          confidence: 0.85,
          rawSample: h1Text,
        });
      }
    }

    const topLevelFields: DomElementLike[] = [];
    walkElements(scope, node => {
      if (node !== scope && node.hasAttribute('data-section')) {
        return false;
      }
      if (node !== scope && (node.hasAttribute('data-field') || node.hasAttribute('data-semantic') || node.hasAttribute('itemprop'))) {
        topLevelFields.push(node);
      }
    }, { skipNoise: true });

    for (const el of topLevelFields) {
      const rawAttr = el.getAttribute('data-field') ?? el.getAttribute('data-semantic') ?? el.getAttribute('itemprop') ?? '';
      const mapped = canonicalKey(rawAttr) ?? rawAttr.trim();
      if (!mapped) continue;
      const tag = el.tagName.toUpperCase();
      const val = tag === 'IMG'
        ? el.getAttribute('src') ?? ''
        : tag === 'A'
          ? el.getAttribute('href') ?? cleanText(el.textContent)
          : cleanText(el.textContent);
      if (!val) continue;
      recordHit({
        field: mapped,
        value: mapped.endsWith('_count') ? parseNumericMetric(val) ?? val : val,
        selector: computeStableSelector(el),
        strategy: 'semantic_dom',
        confidence: 0.9,
        rawSample: val.slice(0, 140),
      });
    }

    // 3. Definition lists (dt -> dd) & Key-Value spans
    for (const dt of queryAll(scope, 'dt')) {
      const key = canonicalKey(dt.textContent ?? '');
      if (!key) continue;
      // Locate sibling dd in parent
      walkElements(scope, candidate => {
        for (let i = 0; i < candidate.children.length - 1; i++) {
          if (candidate.children[i] === dt && candidate.children[i + 1]?.tagName.toUpperCase() === 'DD') {
            const val = cleanText(candidate.children[i + 1]!.textContent);
            if (val) {
              recordHit({
                field: key,
                value: key.endsWith('_count') ? parseNumericMetric(val) ?? val : val,
                selector: computeStableSelector(candidate.children[i + 1]!),
                strategy: 'semantic_dom',
                confidence: 0.84,
                rawSample: val.slice(0, 140),
              });
            }
          }
        }
      }, { skipNoise: true });
    }

    // 4. Skill badges / chips
    const skillNodes = queryAll(scope, '[data-skill], .skill-tag, .skill-pill, [data-field="skill"]');
    if (skillNodes.length) {
      const skills = skillNodes.map(n => cleanText(n.textContent)).filter(Boolean);
      if (skills.length) {
        recordHit({
          field: 'skills',
          value: [...new Set(skills)],
          selector: computeStableSelector(skillNodes[0]!),
          strategy: 'semantic_dom',
          confidence: 0.86,
          rawSample: skills.slice(0, 5).join(', '),
        });
      }
    }

    // 5. Wikibase / Wikidata semantic entity statements (#firstHeading, #P856, #P571, #P452, etc.)
    if (queryAll(doc, '.wikibase-entitytermsview-heading-description, .wikibase-statementgroupview').length > 0) {
      detectWikibaseFields(doc, scope, sourceUrl, recordHit);
    }
  }

  const values: Record<string, unknown> = {};
  const provenance: Record<string, FieldProvenance> = {};
  for (const [key, hit] of hits) {
    values[key] = hit.value;
    provenance[key] = {
      fieldPath: key,
      strategy: hit.strategy,
      ...(hit.selector ? { selector: hit.selector } : {}),
      confidence: hit.confidence,
      rawSample: hit.rawSample,
      sourceUrl,
      extractedAt,
    };
  }
  return { values, provenance };
}
