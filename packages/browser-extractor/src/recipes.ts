import { cleanText, computeStableSelector, queryAll, queryOne } from './dom-analyzer.ts';
import type { DomDocumentLike, DomElementLike, ExtractionRecipe, FieldMappingRule, FieldProvenance } from './types.ts';

function setNestedPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.').filter(Boolean);
  if (!parts.length) return;
  let cursor: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    const existing = cursor[part];
    if (typeof existing !== 'object' || existing === null || Array.isArray(existing)) {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]!] = value;
}

function readNodeValue(node: DomElementLike, rule: FieldMappingRule): string {
  const attr = rule.attribute;
  if (!attr || attr === 'text') return cleanText(node.textContent);
  return cleanText(node.getAttribute(attr));
}

function transformValue(raw: string, transform: FieldMappingRule['transform']): unknown {
  if (!raw) return undefined;
  switch (transform) {
    case 'number': {
      const n = Number(raw.replace(/,/gu, ''));
      return Number.isFinite(n) ? n : raw;
    }
    case 'integer': {
      const n = Number.parseInt(raw.replace(/[^\d-]/gu, ''), 10);
      return Number.isFinite(n) ? n : raw;
    }
    case 'split_comma':
      return raw.split(/[,•|]/u).map(s => s.trim()).filter(Boolean);
    default:
      return raw;
  }
}

export function matchRecipe(
  recipes: readonly ExtractionRecipe[],
  url: string,
  actorId: string,
): ExtractionRecipe | undefined {
  let hostname = '';
  let pathname = '';
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname.toLowerCase();
    pathname = parsed.pathname;
  } catch {
    return undefined;
  }
  return recipes.find(recipe => {
    const actorMatch = recipe.actorIds.includes('*') || recipe.actorIds.includes(actorId);
    if (!actorMatch) return false;
    const hostOk = recipe.hostPattern === '*' || recipe.hostPattern.toLowerCase() === hostname;
    if (!hostOk) return false;
    if (recipe.pathPattern && !pathname.startsWith(recipe.pathPattern)) return false;
    return true;
  });
}

export function applyRecipe(
  doc: DomDocumentLike,
  recipe: ExtractionRecipe,
  url: string,
  extractedAt: string,
): {
  records: Record<string, unknown>[];
  provenance: Record<string, FieldProvenance>;
} {
  const provenance: Record<string, FieldProvenance> = {};

  const extractOneContainer = (scope: DomDocumentLike | DomElementLike, rules: readonly FieldMappingRule[]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const rule of rules) {
      if (rule.childFields?.length) {
        const items = queryAll(scope, rule.selector);
        const mapped = items.map(itemEl => extractOneContainer(itemEl, rule.childFields!)).filter(o => Object.keys(o).length > 0);
        if (mapped.length) {
          setNestedPath(out, rule.fieldPath, mapped);
          provenance[rule.fieldPath] = {
            fieldPath: rule.fieldPath,
            strategy: 'recipe',
            selector: rule.selector,
            confidence: 0.96,
            rawSample: `${mapped.length} item(s)`,
            sourceUrl: url,
            extractedAt,
          };
        }
        continue;
      }
      if (rule.multiple) {
        const nodes = queryAll(scope, rule.selector);
        const vals = nodes.map(n => transformValue(readNodeValue(n, rule), rule.transform)).filter(v => v !== undefined);
        if (vals.length) {
          setNestedPath(out, rule.fieldPath, vals);
          provenance[rule.fieldPath] = {
            fieldPath: rule.fieldPath,
            strategy: 'recipe',
            selector: rule.selector,
            confidence: 0.95,
            rawSample: vals.slice(0, 3).join(', ').slice(0, 120),
            sourceUrl: url,
            extractedAt,
          };
        }
      } else {
        const node = queryOne(scope, rule.selector);
        if (!node) continue;
        const raw = readNodeValue(node, rule);
        const val = transformValue(raw, rule.transform);
        if (val !== undefined) {
          setNestedPath(out, rule.fieldPath, val);
          provenance[rule.fieldPath] = {
            fieldPath: rule.fieldPath,
            strategy: 'recipe',
            selector: computeStableSelector(node),
            confidence: 0.96,
            rawSample: String(raw).slice(0, 140),
            sourceUrl: url,
            extractedAt,
          };
        }
      }
    }
    return out;
  };

  if (recipe.mode === 'list' && recipe.itemSelector) {
    const itemEls = queryAll(doc, recipe.itemSelector);
    const records = itemEls
      .map(el => extractOneContainer(el, recipe.fields))
      .filter(r => Object.keys(r).length > 0);
    return { records, provenance };
  }

  const single = extractOneContainer(doc, recipe.fields);
  return {
    records: Object.keys(single).length ? [single] : [],
    provenance,
  };
}

export function actorTargetCollection(actorId: string): {
  collection: 'profiles' | 'companies' | 'posts' | 'jobs' | 'employees' | 'reactions' | 'comments' | 'reshares';
  mode: 'single' | 'list';
} {
  if (actorId === '01-profile-detail' || actorId === '06-profile-full-sections') return { collection: 'profiles', mode: 'single' };
  if (actorId === '03-profile-search' || actorId === '05-profile-batch') return { collection: 'profiles', mode: 'list' };
  if (actorId === '02-company-detail') return { collection: 'companies', mode: 'single' };
  if (actorId === '04-company-search') return { collection: 'companies', mode: 'list' };
  if (actorId === '07-company-employees') return { collection: 'employees', mode: 'list' };
  if (actorId === '08-company-posts-batch' || actorId === '09-profile-posts' || actorId === '10-mass-profile-posts' || actorId === '11-posts-search' || actorId === '12-company-posts') {
    return { collection: 'posts', mode: 'list' };
  }
  if (actorId === '13-post-detail') return { collection: 'posts', mode: 'single' };
  if (actorId === '14-jobs-search') return { collection: 'jobs', mode: 'list' };
  if (actorId === '15-job-detail') return { collection: 'jobs', mode: 'single' };
  if (actorId === '16-profile-reactions' || actorId === '17-post-reactions') return { collection: 'reactions', mode: 'list' };
  if (actorId === '18-profile-comments' || actorId === '19-post-engagements') return { collection: 'comments', mode: 'list' };
  if (actorId === '20-post-reshares') return { collection: 'reshares', mode: 'list' };
  return { collection: 'profiles', mode: 'single' };
}
