import { cleanText, queryAll, queryOne } from './dom-analyzer.ts';
import type { DomDocumentLike, DomElementLike, StructuredMetadataResult } from './types.ts';

function extractMicrodataScope(scope: DomElementLike): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const itemType = scope.getAttribute('itemtype');
  if (itemType) out['@type'] = itemType;
  const props = queryAll(scope, '[itemprop]');
  for (const propEl of props) {
    const key = propEl.getAttribute('itemprop')?.trim();
    if (!key) continue;
    let val: unknown;
    const tag = propEl.tagName.toUpperCase();
    if (propEl.hasAttribute('itemscope') && propEl !== scope) {
      val = extractMicrodataScope(propEl);
    } else if (tag === 'META') {
      val = propEl.getAttribute('content') ?? '';
    } else if (tag === 'A' || tag === 'LINK') {
      val = propEl.getAttribute('href') ?? cleanText(propEl.textContent);
    } else if (tag === 'IMG') {
      val = propEl.getAttribute('src') ?? '';
    } else if (tag === 'TIME') {
      val = propEl.getAttribute('datetime') ?? cleanText(propEl.textContent);
    } else {
      val = cleanText(propEl.textContent);
    }
    if (val === undefined || val === '') continue;
    if (Object.hasOwn(out, key)) {
      const prev = out[key];
      out[key] = Array.isArray(prev) ? [...prev, val] : [prev, val];
    } else {
      out[key] = val;
    }
  }
  return out;
}

export function extractStructuredMetadata(doc: DomDocumentLike): StructuredMetadataResult {
  const jsonLd: Record<string, unknown>[] = [];
  for (const script of queryAll(doc, 'script[type="application/ld+json"]')) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === 'object' && entry !== null) {
            jsonLd.push(entry as Record<string, unknown>);
          }
        }
      } else if (typeof parsed === 'object' && parsed !== null) {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj['@graph'])) {
          for (const node of obj['@graph']) {
            if (typeof node === 'object' && node !== null) jsonLd.push(node as Record<string, unknown>);
          }
        } else {
          jsonLd.push(obj);
        }
      }
    } catch {
      // Ignore malformed third-party JSON-LD without failing extraction
    }
  }

  const openGraph: Record<string, string> = {};
  const twitter: Record<string, string> = {};
  const meta: Record<string, string> = {};

  for (const tag of queryAll(doc, 'meta')) {
    const prop = tag.getAttribute('property')?.trim();
    const name = tag.getAttribute('name')?.trim();
    const content = cleanText(tag.getAttribute('content'));
    if (!content) continue;
    if (prop?.startsWith('og:')) openGraph[prop.slice(3)] = content;
    else if (name?.startsWith('twitter:')) twitter[name.slice(8)] = content;
    else if (name) meta[name] = content;
  }

  const microdata = queryAll(doc, '[itemscope]').map(extractMicrodataScope);
  const canonicalUrl = queryOne(doc, 'link[rel="canonical"]')?.getAttribute('href')?.trim() || undefined;

  return {
    jsonLd,
    openGraph,
    twitter,
    meta,
    microdata,
    ...(canonicalUrl ? { canonicalUrl } : {}),
  };
}
