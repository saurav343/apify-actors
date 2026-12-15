import {
  extractFromDocument,
  startVisualPickerInBrowser,
} from '../../../packages/browser-extractor/src/browser.ts';
import type {
  DomDocumentLike,
  ExtractionRecipe,
} from '../../../packages/browser-extractor/src/browser.ts';

declare global {
  interface Window {
    __actorStudioExtract?: (params: {
      actorId: string;
      input?: Record<string, unknown>;
      recipes?: readonly ExtractionRecipe[];
    }) => ReturnType<typeof extractFromDocument>;
    __actorStudioVisualPick?: typeof startVisualPickerInBrowser;
  }
}

window.__actorStudioExtract = async params => {
  return extractFromDocument(document as unknown as DomDocumentLike, {
    actorId: params.actorId,
    url: window.location.href,
    ...(params.input ? { input: params.input } : {}),
    ...(params.recipes ? { recipes: params.recipes } : {}),
  });
};

window.__actorStudioVisualPick = startVisualPickerInBrowser;
