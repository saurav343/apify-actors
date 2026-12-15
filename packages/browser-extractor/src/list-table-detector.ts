import { classTokens, cleanText, computeStableSelector, isNoiseElement, queryAll, tagUpper, walkElements } from './dom-analyzer.ts';
import type { DetectedListItem, DetectedRepeatedList, DetectedTable, DomDocumentLike, DomElementLike } from './types.ts';

export function detectTables(doc: DomDocumentLike, mainRoot: DomElementLike | null): DetectedTable[] {
  const scope = mainRoot ?? doc.body;
  if (!scope) return [];
  const results: DetectedTable[] = [];

  for (const table of queryAll(scope, 'table')) {
    const trs = queryAll(table, 'tr');
    if (!trs.length) continue;

    let headers: string[] = [];
    const rows: Record<string, string>[] = [];

    for (let idx = 0; idx < trs.length; idx++) {
      const tr = trs[idx]!;
      const ths = queryAll(tr, 'th');
      const tds = queryAll(tr, 'td');
      if (idx === 0 && ths.length > 0) {
        headers = ths.map((th, i) => cleanText(th.textContent) || `col_${i + 1}`);
        continue;
      }
      if (!tds.length) continue;
      if (!headers.length) {
        headers = tds.map((_, i) => `col_${i + 1}`);
      }
      const rowObj: Record<string, string> = {};
      let nonEmpty = false;
      for (let c = 0; c < tds.length; c++) {
        const key = headers[c] ?? `col_${c + 1}`;
        const val = cleanText(tds[c]!.textContent);
        if (val) nonEmpty = true;
        rowObj[key] = val;
      }
      if (nonEmpty) rows.push(rowObj);
    }

    if (rows.length) {
      results.push({
        selector: computeStableSelector(table),
        headers,
        rows,
      });
    }
  }
  return results;
}

function itemSignature(el: DomElementLike): string {
  const cls = classTokens(el).slice(0, 2).sort().join('.');
  return `${tagUpper(el)}${cls ? `.${cls}` : ''}`;
}

function extractListItem(el: DomElementLike): DetectedListItem {
  const fields: Record<string, string> = {};
  for (const fieldNode of queryAll(el, '[data-field], [itemprop]')) {
    const k = (fieldNode.getAttribute('data-field') ?? fieldNode.getAttribute('itemprop') ?? '').trim();
    if (!k) continue;
    const tag = tagUpper(fieldNode);
    const val = tag === 'A'
      ? fieldNode.getAttribute('href') ?? cleanText(fieldNode.textContent)
      : tag === 'IMG'
        ? fieldNode.getAttribute('src') ?? ''
        : cleanText(fieldNode.textContent);
    if (val) fields[k] = val;
  }

  const heading = queryAll(el, 'h2, h3, h4, strong')[0];
  const anchor = queryAll(el, 'a')[0];
  const timeEl = queryAll(el, 'time')[0];
  const para = queryAll(el, 'p')[0];

  const title = fields['title'] ?? fields['name'] ?? fields['fullname'] ?? cleanText(heading?.textContent) ?? cleanText(anchor?.textContent);
  const url = fields['url'] ?? fields['profile_url'] ?? fields['company_url'] ?? fields['job_url'] ?? fields['post_url'] ?? anchor?.getAttribute('href')?.trim();
  const date = fields['date'] ?? fields['duration'] ?? fields['posted_at'] ?? cleanText(timeEl?.textContent);
  const description = fields['description'] ?? fields['text'] ?? cleanText(para?.textContent);
  const subtitle = fields['subtitle'] ?? fields['headline'] ?? fields['company'] ?? fields['school'] ?? fields['issuer'];

  return {
    ...(title ? { title } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    ...(url ? { url } : {}),
    ...(date ? { date } : {}),
    fields,
  };
}

export function detectRepeatedLists(doc: DomDocumentLike, mainRoot: DomElementLike | null): DetectedRepeatedList[] {
  const scope = mainRoot ?? doc.body;
  if (!scope) return [];

  const discovered: DetectedRepeatedList[] = [];
  const visitedContainers = new Set<DomElementLike>();

  walkElements(scope, container => {
    if (visitedContainers.has(container)) return;
    if (isNoiseElement(container)) return false;

    const children = Array.from(container.children).filter(c => !isNoiseElement(c) && tagUpper(c) !== 'H1' && tagUpper(c) !== 'H2' && tagUpper(c) !== 'H3');
    if (children.length < 2) return;

    const groups = new Map<string, DomElementLike[]>();
    for (const child of children) {
      const sig = itemSignature(child);
      const list = groups.get(sig) ?? [];
      list.push(child);
      groups.set(sig, list);
    }

    for (const [, items] of groups) {
      if (items.length < 2) continue;
      // Ignore trivial empty/single-word navigation links unless structured items
      const extracted = items.map(extractListItem).filter(item =>
        Boolean(item.title || item.description || Object.keys(item.fields).length > 0),
      );
      if (extracted.length < 2) continue;

      const sectionHint = container.getAttribute('data-section')
        ?? container.getAttribute('aria-label')
        ?? container.getAttribute('id')
        ?? container.getAttribute('class')
        ?? tagUpper(container).toLowerCase();

      visitedContainers.add(container);
      discovered.push({
        selector: computeStableSelector(container),
        sectionHint: cleanText(sectionHint),
        itemCount: extracted.length,
        items: extracted,
      });
      break;
    }
  }, { skipNoise: true });

  return discovered;
}
