import { parse } from 'parse5';
import { extractFromDocument } from './universal-extractor.ts';
import type { DomDocumentLike, DomElementLike, ExtractOptions, ExtractedPageResult } from './types.ts';

interface Parse5Attr {
  name: string;
  value: string;
}

interface Parse5Node {
  nodeName: string;
  tagName?: string;
  attrs?: Parse5Attr[];
  value?: string;
  childNodes?: Parse5Node[];
}

function nodeText(node: Parse5Node): string {
  if (node.nodeName === '#text') return node.value ?? '';
  if (!node.childNodes?.length) return '';
  return node.childNodes.map(nodeText).join('');
}

function wrapElement(node: Parse5Node): DomElementLike {
  const attrs = new Map<string, string>();
  for (const attr of node.attrs ?? []) {
    attrs.set(attr.name.toLowerCase(), attr.value);
  }
  const childElements = (node.childNodes ?? [])
    .filter(c => typeof c.tagName === 'string')
    .map(wrapElement);

  return {
    tagName: (node.tagName ?? node.nodeName).toUpperCase(),
    id: attrs.get('id') ?? '',
    className: attrs.get('class') ?? '',
    get textContent() {
      return nodeText(node);
    },
    children: childElements,
    getAttribute(name: string): string | null {
      return attrs.get(name.toLowerCase()) ?? null;
    },
    hasAttribute(name: string): boolean {
      return attrs.has(name.toLowerCase());
    },
  };
}

function findTag(node: DomElementLike | null, tagUpper: string): DomElementLike | null {
  if (!node) return null;
  if (node.tagName.toUpperCase() === tagUpper) return node;
  for (let i = 0; i < node.children.length; i++) {
    const found = findTag(node.children[i]!, tagUpper);
    if (found) return found;
  }
  return null;
}

export function createDocumentFromHtml(html: string): DomDocumentLike {
  const parsed = parse(html) as unknown as Parse5Node;
  const htmlNode = (parsed.childNodes ?? []).find(c => c.tagName?.toLowerCase() === 'html');
  const rootEl = htmlNode ? wrapElement(htmlNode) : null;
  const bodyEl = findTag(rootEl, 'BODY') ?? rootEl;
  const titleEl = findTag(rootEl, 'TITLE');
  return {
    ...(titleEl?.textContent ? { title: titleEl.textContent } : {}),
    documentElement: rootEl,
    body: bodyEl,
  };
}

export async function extractFromHtml(html: string, options: ExtractOptions): Promise<ExtractedPageResult> {
  const doc = createDocumentFromHtml(html);
  return extractFromDocument(doc, options);
}
