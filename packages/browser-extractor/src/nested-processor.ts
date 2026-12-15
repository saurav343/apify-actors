import { cleanText, queryAll, walkElements } from './dom-analyzer.ts';
import type { DetectedRepeatedList, DomDocumentLike, DomElementLike } from './types.ts';

function collectDirectFields(node: DomElementLike): DomElementLike[] {
  const fields: DomElementLike[] = [];
  walkElements(node, el => {
    if (el !== node && el.hasAttribute('data-nested-item')) {
      return false;
    }
    if (el !== node && el.hasAttribute('data-field')) {
      fields.push(el);
    }
  }, { skipNoise: true });
  return fields;
}

function classifySection(hint: string): string | undefined {
  const lower = hint.toLowerCase();
  if (/experience|career|work|role/u.test(lower)) return 'experience';
  if (/education|school|academic|degree/u.test(lower)) return 'education';
  if (/project/u.test(lower)) return 'projects';
  if (/certif|license/u.test(lower)) return 'certifications';
  if (/language/u.test(lower)) return 'languages';
  if (/comment|reply|replies/u.test(lower)) return 'comments';
  if (/reaction|like/u.test(lower)) return 'reactions';
  if (/reshare|repost/u.test(lower)) return 'reshares';
  if (/employee|team|staff|member/u.test(lower)) return 'employees';
  if (/post|feed|article|update/u.test(lower)) return 'posts';
  if (/job|opening|position|vacancy/u.test(lower)) return 'jobs';
  if (/compan|organization/u.test(lower)) return 'companies';
  return undefined;
}

export function extractNestedSections(
  doc: DomDocumentLike,
  mainRoot: DomElementLike | null,
  lists: readonly DetectedRepeatedList[],
): Record<string, Record<string, unknown>[]> {
  const sections: Record<string, Record<string, unknown>[]> = {};
  const scope = mainRoot ?? doc.body;

  // 1. Explicit [data-section] DOM blocks (reliable nested structure handling)
  if (scope) {
    for (const secEl of queryAll(scope, '[data-section]')) {
      const name = secEl.getAttribute('data-section')?.trim();
      const canonical = name ? classifySection(name) ?? name : undefined;
      if (!canonical) continue;
      const itemNodes = queryAll(secEl, '[data-item], article, li');
      if (!itemNodes.length) continue;

      const parsedItems: Record<string, unknown>[] = [];
      for (const node of itemNodes) {
        const obj: Record<string, unknown> = {};
        for (const fieldEl of collectDirectFields(node)) {
          const fieldName = fieldEl.getAttribute('data-field')?.trim();
          if (!fieldName) continue;
          const tag = fieldEl.tagName.toUpperCase();
          if (fieldEl.hasAttribute('data-list')) {
            const subVals = cleanText(fieldEl.textContent).split(/[,•|]/u).map(s => s.trim()).filter(Boolean);
            obj[fieldName] = subVals;
          } else if (tag === 'A') {
            obj[fieldName] = fieldEl.getAttribute('href')?.trim() || cleanText(fieldEl.textContent);
          } else if (tag === 'IMG') {
            obj[fieldName] = fieldEl.getAttribute('src')?.trim() || '';
          } else {
            const text = cleanText(fieldEl.textContent);
            if (text) obj[fieldName] = text;
          }
        }
        // Check nested sub-replies / sub-roles if present
        const nestedReplyEls = queryAll(node, '[data-nested-item]');
        if (nestedReplyEls.length) {
          obj['replies'] = nestedReplyEls.map(sub => {
            const r: Record<string, unknown> = {};
            for (const subField of queryAll(sub, '[data-field]')) {
              const fn = subField.getAttribute('data-field')?.trim();
              if (fn) r[fn] = cleanText(subField.textContent);
            }
            return r;
          });
        }
        if (Object.keys(obj).length) parsedItems.push(obj);
      }
      if (parsedItems.length) {
        sections[canonical] = parsedItems;
      }
    }
  }

  // 2. Fallback from repeated lists detected heuristically
  for (const list of lists) {
    const key = classifySection(list.sectionHint);
    if (!key || sections[key]) continue;
    sections[key] = list.items.map(item => ({
      ...item.fields,
      ...(item.title && !item.fields['title'] && !item.fields['name'] ? { title: item.title } : {}),
      ...(item.subtitle && !item.fields['subtitle'] && !item.fields['company'] && !item.fields['school']
        ? { subtitle: item.subtitle }
        : {}),
      ...(item.description && !item.fields['description'] && !item.fields['text'] ? { description: item.description } : {}),
      ...(item.url && !item.fields['url'] ? { url: item.url } : {}),
      ...(item.date && !item.fields['date'] && !item.fields['duration'] ? { date: item.date } : {}),
    }));
  }

  return sections;
}
