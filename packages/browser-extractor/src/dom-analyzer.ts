import type { DomAnalysisReport, DomDocumentLike, DomElementLike } from './types.ts';

const NOISE_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH', 'TEMPLATE', 'IFRAME']);
const LANDMARK_NOISE_TAGS = new Set(['NAV', 'FOOTER']);

export function cleanText(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/\s+/gu, ' ').trim();
}

export function tagUpper(el: DomElementLike): string {
  return el.tagName.toUpperCase();
}

export function classTokens(el: DomElementLike): string[] {
  const raw = el.getAttribute('class') ?? el.className ?? '';
  return raw.split(/\s+/u).map(s => s.trim()).filter(Boolean);
}

export function isNoiseElement(el: DomElementLike): boolean {
  const tag = tagUpper(el);
  if (NOISE_TAGS.has(tag)) return true;
  if (LANDMARK_NOISE_TAGS.has(tag)) return true;
  if (el.getAttribute('aria-hidden') === 'true') return true;
  if (el.hasAttribute('hidden')) return true;
  return false;
}

export function walkElements(
  root: DomElementLike,
  visitor: (el: DomElementLike) => boolean | void,
  options?: { skipNoise?: boolean },
): void {
  const stack: DomElementLike[] = [root];
  while (stack.length) {
    const current = stack.pop()!;
    if (options?.skipNoise && current !== root && isNoiseElement(current)) continue;
    const stopChildren = visitor(current);
    if (stopChildren === false) continue;
    const children = current.children;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if (child) stack.push(child);
    }
  }
}

function matchesSimpleSelector(el: DomElementLike, token: string): boolean {
  if (!token || token === '*') return true;
  let rest = token.trim();

  // Extract attribute clauses [attr="val"] or [attr]
  const attrChecks: { name: string; value?: string; op?: '=' | '*=' }[] = [];
  rest = rest.replace(/\[([^\]=*\s]+)(?:(\*?=)"([^"]*)")?\]/gu, (_full, name: string, op?: string, val?: string) => {
    attrChecks.push({
      name,
      ...(op === '=' || op === '*=' ? { op } : {}),
      ...(val !== undefined ? { value: val } : {}),
    });
    return '';
  });

  // Extract #id and .classes
  let requiredId: string | undefined;
  const requiredClasses: string[] = [];
  rest = rest.replace(/#([A-Za-z0-9_-]+)/gu, (_full, idVal: string) => {
    requiredId = idVal;
    return '';
  });
  rest = rest.replace(/\.([A-Za-z0-9_-]+)/gu, (_full, clsVal: string) => {
    requiredClasses.push(clsVal);
    return '';
  });

  const requiredTag = rest.trim().toUpperCase();
  if (requiredTag && tagUpper(el) !== requiredTag) return false;
  if (requiredId && (el.getAttribute('id') ?? el.id) !== requiredId) return false;
  if (requiredClasses.length) {
    const tokens = new Set(classTokens(el));
    for (const cls of requiredClasses) {
      if (!tokens.has(cls)) return false;
    }
  }
  for (const attr of attrChecks) {
    if (!el.hasAttribute(attr.name)) return false;
    const actual = el.getAttribute(attr.name) ?? '';
    if (attr.op === '=' && actual !== attr.value) return false;
    if (attr.op === '*=' && attr.value !== undefined && !actual.includes(attr.value)) return false;
  }
  return true;
}

function querySingleChain(root: DomElementLike, selector: string): DomElementLike[] {
  const parts = selector.trim().replace(/\s*>\s*/gu, ' > ').split(/\s+/u).filter(Boolean);
  if (!parts.length) return [];

  let currentSet: DomElementLike[] = [root];
  let directChildOnly = false;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (part === '>') {
      directChildOnly = true;
      continue;
    }
    const matched = new Set<DomElementLike>();
    for (const container of currentSet) {
      if (directChildOnly) {
        for (let c = 0; c < container.children.length; c++) {
          const child = container.children[c];
          if (child && matchesSimpleSelector(child, part)) matched.add(child);
        }
      } else {
        walkElements(container, el => {
          if (i === 0 && el === root) {
            if (matchesSimpleSelector(el, part)) matched.add(el);
            return;
          }
          if (el !== container && matchesSimpleSelector(el, part)) matched.add(el);
        });
      }
    }
    currentSet = [...matched];
    directChildOnly = false;
    if (!currentSet.length) break;
  }
  return currentSet;
}

export function queryAll(root: DomDocumentLike | DomElementLike | null | undefined, selector: string): DomElementLike[] {
  if (!root || !selector.trim()) return [];
  if ('querySelectorAll' in root && typeof root.querySelectorAll === 'function') {
    try {
      return Array.from(root.querySelectorAll(selector));
    } catch {
      // Fallback to structural matcher for non-standard selectors
    }
  }
  const baseEl = 'body' in root ? (root.documentElement ?? root.body) : root;
  if (!baseEl) return [];
  const results: DomElementLike[] = [];
  const seen = new Set<DomElementLike>();
  for (const branch of selector.split(',')) {
    const trimmed = branch.trim();
    if (!trimmed) continue;
    for (const hit of querySingleChain(baseEl, trimmed)) {
      if (!seen.has(hit)) {
        seen.add(hit);
        results.push(hit);
      }
    }
  }
  return results;
}

export function queryOne(root: DomDocumentLike | DomElementLike | null | undefined, selector: string): DomElementLike | undefined {
  return queryAll(root, selector)[0];
}

export function computeStableSelector(el: DomElementLike): string {
  const id = el.getAttribute('id') || el.id;
  if (id && /^[A-Za-z][A-Za-z0-9_-]*$/u.test(id)) {
    return `#${id}`;
  }
  for (const attr of ['data-field', 'data-testid', 'data-test-id', 'itemprop']) {
    const val = el.getAttribute(attr);
    if (val) return `[${attr}="${val.replace(/"/gu, '\\"')}"]`;
  }
  const tag = tagUpper(el).toLowerCase();
  const classes = classTokens(el).filter(c => /^[A-Za-z][A-Za-z0-9_-]*$/u.test(c)).slice(0, 2);
  return classes.length ? `${tag}.${classes.join('.')}` : tag;
}

export function selectMainContentRoot(doc: DomDocumentLike): { root: DomElementLike | null; selector: string } {
  for (const candidate of ['#profile-root', '#company-root', '#job-root', '#post-root', 'main', '[role="main"]', 'article']) {
    const hit = queryOne(doc, candidate);
    if (hit) return { root: hit, selector: computeStableSelector(hit) };
  }
  return { root: doc.body, selector: 'body' };
}

export function analyzeDom(doc: DomDocumentLike): DomAnalysisReport {
  const { root, selector } = selectMainContentRoot(doc);
  let headingCount = 0;
  let sectionCount = 0;
  let tableCount = 0;
  let repeatedListCount = 0;
  let noiseRemovedCount = 0;
  let textBlockCount = 0;

  if (doc.body) {
    walkElements(doc.body, el => {
      if (el !== doc.body && isNoiseElement(el)) {
        noiseRemovedCount++;
        return false;
      }
      const tag = tagUpper(el);
      if (/^H[1-6]$/u.test(tag)) headingCount++;
      if (tag === 'SECTION' || tag === 'ARTICLE') sectionCount++;
      if (tag === 'TABLE') tableCount++;
      if (tag === 'UL' || tag === 'OL') repeatedListCount++;
      if (tag === 'P' || tag === 'LI' || tag === 'DD') {
        if (cleanText(el.textContent).length > 0) textBlockCount++;
      }
    });
  }

  const htmlEl = doc.documentElement;
  const language = htmlEl?.getAttribute('lang')?.trim() || undefined;
  const canonicalEl = queryOne(doc, 'link[rel="canonical"]');
  const canonicalUrl = canonicalEl?.getAttribute('href')?.trim() || undefined;
  const titleEl = queryOne(doc, 'title');
  const title = cleanText(doc.title ?? titleEl?.textContent);

  return {
    title,
    ...(canonicalUrl ? { canonicalUrl } : {}),
    ...(language ? { language } : {}),
    mainSelector: root ? selector : 'none',
    headingCount,
    sectionCount,
    tableCount,
    repeatedListCount,
    noiseRemovedCount,
    textBlockCount,
  };
}
