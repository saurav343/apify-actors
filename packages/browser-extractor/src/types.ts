export type ExtractionStrategy =
  | 'recipe'
  | 'structured_metadata'
  | 'semantic_dom'
  | 'list_table'
  | 'nested_section'
  | 'local_ai'
  | 'visual_map';

export interface DomElementLike {
  readonly tagName: string;
  readonly id: string;
  readonly className: string;
  readonly textContent: string | null;
  readonly children: ArrayLike<DomElementLike>;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  querySelectorAll?(selector: string): ArrayLike<DomElementLike>;
}

export interface DomDocumentLike {
  readonly title?: string;
  readonly body: DomElementLike | null;
  readonly documentElement?: DomElementLike | null;
  querySelectorAll?(selector: string): ArrayLike<DomElementLike>;
}

export interface FieldProvenance {
  fieldPath: string;
  strategy: ExtractionStrategy;
  selector?: string;
  confidence: number;
  rawSample: string;
  sourceUrl: string;
  extractedAt: string;
}

export interface FieldMappingRule {
  fieldPath: string;
  selector: string;
  attribute?: string;
  multiple?: boolean;
  transform?: 'trim' | 'number' | 'integer' | 'split_comma' | 'url';
  childFields?: FieldMappingRule[];
}

export interface ExtractionRecipe {
  id: string;
  name: string;
  version: number;
  hostPattern: string;
  pathPattern?: string;
  actorIds: string[];
  mode: 'single' | 'list';
  itemSelector?: string;
  fields: FieldMappingRule[];
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface DomAnalysisReport {
  title: string;
  canonicalUrl?: string;
  language?: string;
  mainSelector: string;
  headingCount: number;
  sectionCount: number;
  tableCount: number;
  repeatedListCount: number;
  noiseRemovedCount: number;
  textBlockCount: number;
}

export interface StructuredMetadataResult {
  jsonLd: Record<string, unknown>[];
  openGraph: Record<string, string>;
  twitter: Record<string, string>;
  meta: Record<string, string>;
  microdata: Record<string, unknown>[];
  canonicalUrl?: string;
}

export interface DetectedTable {
  selector: string;
  headers: string[];
  rows: Record<string, string>[];
}

export interface DetectedListItem {
  title?: string;
  subtitle?: string;
  description?: string;
  url?: string;
  date?: string;
  fields: Record<string, string>;
}

export interface DetectedRepeatedList {
  selector: string;
  sectionHint: string;
  itemCount: number;
  items: DetectedListItem[];
}

export interface LocalAiMappingRequest {
  actorId: string;
  url: string;
  title: string;
  targetFields: string[];
  snippets: { selector: string; text: string }[];
}

export interface LocalAiMapper {
  readonly name: string;
  mapFields(request: LocalAiMappingRequest): Promise<Record<string, { value: unknown; selector?: string; confidence?: number }>>;
}

export interface VisualPickResult {
  selector: string;
  tagName: string;
  textSample: string;
  attributeSuggested: string;
  href?: string;
  src?: string;
}

export interface ExtractOptions {
  actorId: string;
  url: string;
  input?: Record<string, unknown>;
  recipes?: readonly ExtractionRecipe[];
  aiMapper?: LocalAiMapper;
  now?: () => string;
}

export interface ExtractedPageResult {
  url: string;
  extractedAt: string;
  recipeId?: string;
  domAnalysis: DomAnalysisReport;
  metadata: StructuredMetadataResult;
  primaryEntity: Record<string, unknown>;
  lists: DetectedRepeatedList[];
  tables: DetectedTable[];
  fieldProvenance: Record<string, FieldProvenance>;
  collection: string;
  collectionPayload: Record<string, Record<string, unknown>[]>;
  warnings: string[];
}
