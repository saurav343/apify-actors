import { cleanText, computeStableSelector } from './dom-analyzer.ts';
import type { DomElementLike, VisualPickResult } from './types.ts';

function toElementLike(node: Element): DomElementLike {
  return {
    tagName: node.tagName,
    id: node.id,
    className: typeof node.className === 'string' ? node.className : '',
    textContent: node.textContent,
    children: node.children as unknown as ArrayLike<DomElementLike>,
    getAttribute: (name: string) => node.getAttribute(name),
    hasAttribute: (name: string) => node.hasAttribute(name),
  };
}

export function buildVisualPick(node: Element): VisualPickResult {
  const selector = computeStableSelector(toElementLike(node));
  const tagName = node.tagName.toUpperCase();
  const href = node.getAttribute('href')?.trim() || undefined;
  const src = node.getAttribute('src')?.trim() || undefined;
  const attributeSuggested = tagName === 'IMG' && src ? 'src' : tagName === 'A' && href ? 'href' : 'text';
  return {
    selector,
    tagName,
    textSample: cleanText(node.textContent).slice(0, 140),
    attributeSuggested,
    ...(href ? { href } : {}),
    ...(src ? { src } : {}),
  };
}

/**
 * Attaches an interactive highlight-and-pick overlay onto the active authorized browser tab.
 * Resolves with VisualPickResult when the user clicks an element, or null on Escape cancel.
 */
export function startVisualPickerInBrowser(): Promise<VisualPickResult | null> {
  return new Promise(resolve => {
    const existing = document.getElementById('actor-studio-visual-mapper-banner');
    existing?.remove();

    const banner = document.createElement('div');
    banner.id = 'actor-studio-visual-mapper-banner';
    banner.style.cssText = [
      'position:fixed',
      'top:12px',
      'right:12px',
      'z-index:2147483647',
      'background:#20263d',
      'color:#ffffff',
      'padding:10px 14px',
      'border-radius:10px',
      'font:600 12px/1.4 Inter,system-ui,sans-serif',
      'box-shadow:0 8px 24px rgba(15,23,42,0.25)',
      'pointer-events:none',
    ].join(';');
    banner.textContent = 'Actor Studio Visual Mapper: click any element to capture its selector (Esc to cancel)';

    const highlight = document.createElement('div');
    highlight.style.cssText = [
      'position:fixed',
      'z-index:2147483646',
      'border:2px solid #4f63dc',
      'background:rgba(79,99,220,0.12)',
      'border-radius:4px',
      'pointer-events:none',
      'display:none',
    ].join(';');

    document.body.append(highlight, banner);

    const cleanup = () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      highlight.remove();
      banner.remove();
    };

    const onMove = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target === highlight || target === banner) return;
      const rect = target.getBoundingClientRect();
      highlight.style.display = 'block';
      highlight.style.left = `${rect.left}px`;
      highlight.style.top = `${rect.top}px`;
      highlight.style.width = `${rect.width}px`;
      highlight.style.height = `${rect.height}px`;
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target === highlight || target === banner) return;
      event.preventDefault();
      event.stopPropagation();
      const pick = buildVisualPick(target);
      cleanup();
      resolve(pick);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cleanup();
        resolve(null);
      }
    };

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  });
}
