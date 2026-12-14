export type Row = Record<string, unknown>;

export const collections = [
  'profiles', 'companies', 'posts', 'jobs', 'employees', 'reactions', 'comments', 'reshares',
] as const;

export type Collection = typeof collections[number];
export type SourceData = Partial<Record<Collection, Row[]>>;
export type Handler = (input: Row, source: SourceData) => Row[];

export interface ActorDefinition {
  id: string;
  inputSchema: Row;
  outputSchema: Row;
  handler: Handler;
  allowProfileHtml?: boolean;
}

export class ActorError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'ActorError';
  }
}

export function isRow(value: unknown): value is Row {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}

export function records(source: SourceData, collection: Collection): Row[] {
  const rows = source[collection];
  if (!rows) {
    throw new ActorError('SOURCE_SCOPE_UNAVAILABLE', `The authorized input has no ${collection} collection.`);
  }
  return rows;
}
