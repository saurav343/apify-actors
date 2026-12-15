export type RecordValue = Record<string, unknown>;

export interface Schema {
  type?: string;
  nullable?: boolean;
  title?: string;
  description?: string;
  editor?: string;
  default?: unknown;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: string[];
  enumTitles?: string[];
  minItems?: number;
  maxItems?: number;
  'x-allowCommaSeparatedIdentifiers'?: boolean;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  additionalProperties?: boolean;
}

export interface Field {
  name: string;
  label: string;
  schema: Schema;
  required: boolean;
  source: boolean;
  identifier?: 'profile' | 'company' | 'post' | 'job';
}

const identifierFields: Record<string, Field['identifier']> = {
  username: 'profile', usernames: 'profile', identifier: 'company', company_name: 'company',
  company_names: 'company', post_urls: 'post', postIds: 'post', job_id: 'job',
};

const identifierLabels: Record<string, string> = {
  username: 'Profile URL or username', usernames: 'Profile URLs or usernames', identifier: 'Company identifier',
  company_name: 'Company URL or name', company_names: 'Company URLs or names', post_urls: 'Post URLs or IDs',
  postIds: 'Post URLs or IDs', job_id: 'Job URLs or IDs',
};

export const maxScalarRuns = 20;
export const maxInputBytes = 8 * 1024 * 1024;

export function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function formFields(schema: Schema): Field[] {
  return Object.entries(schema.properties ?? {}).map(([name, property]) => {
    const identifier = Object.hasOwn(identifierFields, name) ? identifierFields[name] : undefined;
    return {
      name, label: identifierLabels[name] ?? property.title ?? name, schema: property,
      required: schema.required?.includes(name) ?? false,
      source: name === 'sourceData' || name === 'sourceHtml' || name === 'sourceProvider',
      ...(identifier ? { identifier } : {}),
    };
  });
}

export function defaults(schema: Schema): RecordValue {
  return Object.fromEntries(formFields(schema).filter(field => field.schema.default !== undefined)
    .map(field => [field.name, field.schema.default]));
}

export function parseObject(text: string, label = 'Input JSON'): RecordValue {
  let value: unknown;
  try {
    value = JSON.parse(text, (_key, entry: unknown) => {
      if (typeof entry === 'number' && (!Number.isFinite(entry) || (Number.isInteger(entry) && !Number.isSafeInteger(entry)))) {
        throw new RangeError(`${label} has a number outside JavaScript's safe range. Put long identifiers in quotes.`);
      }
      return entry;
    });
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Error(`${label} contains invalid JSON.`);
  }
  if (!isRecord(value)) throw new Error(`${label} must be a JSON object.`);
  return value;
}

export function uniqueValues(values: readonly string[]): string[] {
  return [...new Set(values.map(value => value.trim()).filter(Boolean))];
}

function csvColumn(text: string): string[] {
  const values: string[] = [];
  let cell = '';
  let column = 0;
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index] ?? '';
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else if (quoted || cell.length === 0) quoted = !quoted;
      else cell += char;
    } else if (!quoted && (char === ',' || char === '\n' || char === '\r')) {
      if (column === 0) values.push(cell.trim());
      cell = '';
      if (char === ',') column++;
      else {
        column = 0;
        if (char === '\r' && text[index + 1] === '\n') index++;
      }
    } else cell += char;
  }
  if (quoted) throw new Error('A quoted CSV field is unfinished.');
  if (column === 0 && cell) values.push(cell.trim());
  if (/^(url|urls|identifier|identifiers|id|username|keyword|location|value)s?$/i.test(values[0] ?? '')) values.shift();
  return values.filter(Boolean);
}

export function readValues(raw: string, format: string): string[] {
  const text = raw.trim().replace(/^\uFEFF/, '');
  if (!text) return [];
  if (format === 'json' || (format === 'paste' && text.startsWith('['))) {
    const values: unknown = JSON.parse(text);
    if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) {
      throw new Error('Use a JSON array of strings. Wrap numeric identifiers in quotes.');
    }
    return values.map(value => value.trim()).filter(Boolean);
  }
  return format === 'csv' ? csvColumn(text) : text.split(/\r?\n|\r/u).map(value => value.trim()).filter(Boolean);
}

function identifierError(field: Field, value: string): string | undefined {
  const kind = field.identifier;
  if (!kind) return undefined;
  if (kind === 'profile') return profileKey(value) ? undefined : 'Enter a valid LinkedIn profile URL.';
  const bareLinkedIn = /^(?:[\w-]+\.)*linkedin\.com\//i.test(value);
  const bareShort = kind === 'post' && /^lnkd\.in\//i.test(value);
  if (!/:\/|linkedin\.com|^\/\//i.test(value) && !bareShort) {
    if (kind === 'job' && !/^[1-9]\d*$/.test(value)) return 'Use a LinkedIn job URL or a numeric job ID.';
    if (kind === 'post' && !/^(?:urn:li:(?:activity|share|ugcPost):)?[1-9]\d*$/i.test(value)) return 'Use a LinkedIn post URL or ID.';
    return undefined;
  }
  try {
    const url = new URL((bareLinkedIn && kind !== 'job') || bareShort ? `https://${value}` : value);
    const path = decodeURIComponent(url.pathname);
    if (kind === 'post' && url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      !url.search && !url.hash && url.hostname.toLowerCase() === 'lnkd.in' && /^\/(?:(?:p|g|e)\/)?[A-Za-z0-9_-]{3,64}\/?$/u.test(path)) {
      return undefined;
    }
    const validPath = {
      company: /^\/company\/[\p{L}\p{N}][\p{L}\p{N}_-]*(?:\/(?:home|about|posts|jobs|people|life|events|videos|mycompany))?\/?$/iu,
      job: /^\/jobs\/view\/(?:[^/]+-)?[1-9]\d*\/?$/i,
      post: /^\/(?:posts\/[^/]+[-_](?:activity|share|ugcPost)-\d+(?:-[^/]+)?|feed\/update\/urn:li:(?:activity|share|ugcPost):\d+)\/?$/i,
    }[kind];
    if ((url.protocol === 'https:' || (url.protocol === 'http:' && kind !== 'job')) && !url.username && !url.password && !url.port &&
      (url.hostname === 'linkedin.com' || url.hostname.endsWith('.linkedin.com')) && validPath.test(path)) return undefined;
  } catch { /* the message below also covers malformed URLs */ }
  return `Enter a valid LinkedIn ${kind} URL.`;
}

export function valueErrors(field: Field, values: readonly string[]): { index: number; message: string }[] {
  return values.flatMap((value, index) => {
    if (!value.trim()) return [];
    const itemSchema = field.schema.items ?? field.schema;
    const parts = field.schema['x-allowCommaSeparatedIdentifiers'] ? value.split(',') : [value];
    for (const part of parts) {
      const identifier = part.trim();
      const message = !identifier ? 'Remove the empty identifier.' : itemSchema.enum && !itemSchema.enum.includes(identifier)
        ? 'Select a supported option.' : identifierError(field, identifier);
      if (message) return [{ index, message }];
    }
    return [];
  });
}

export function inputCount(field: Field, values: readonly string[]): number {
  let count = 0;
  for (const value of values) {
    if (!value.trim()) continue;
    count++;
    if (field.schema['x-allowCommaSeparatedIdentifiers']) {
      for (const character of value) if (character === ',') count++;
    }
  }
  return count;
}

function validateField(field: Field, value: unknown): void {
  const schema = field.schema;
  if (schema.nullable && value === null) return;
  const fail = (message: string): never => { throw new Error(`${field.label} ${message}`); };
  if (schema.type === 'array') {
    if (!Array.isArray(value) || value.some(item => typeof item !== 'string' || !item.trim())) return fail('must contain nonempty strings.');
    if (schema.minItems !== undefined && value.length < schema.minItems) fail(`requires at least ${schema.minItems} values.`);
    if (schema.maxItems !== undefined && inputCount(field, value) > schema.maxItems) fail(`accepts at most ${schema.maxItems} values.`);
    const error = valueErrors(field, value)[0];
    if (error) fail(`entry ${error.index + 1}. ${error.message}`);
    return;
  }
  if (schema.type === 'string') {
    if (typeof value !== 'string') return fail('must be text. Keep identifiers in quotes in JSON.');
    if (schema.enum && !schema.enum.includes(value)) fail('must be one of the supported options.');
    if (value.length < (schema.minLength ?? 0) || value.length > (schema.maxLength ?? Infinity)) fail('is outside the supported length.');
    const error = identifierError(field, value);
    if (error) fail(`is invalid. ${error}`);
  } else if (schema.type === 'integer') {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) return fail('must be a whole number.');
    if (value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity)) fail('is outside the supported range.');
  } else if (schema.type === 'boolean' && typeof value !== 'boolean') fail('must be true or false.');
  else if (schema.type === 'object' && !isRecord(value)) fail('must be a JSON object.');
}

export function validateFields(schema: Schema, input: RecordValue, requireAll: boolean): void {
  const fields = formFields(schema);
  const fieldsByName = new Set(fields.map(field => field.name));
  for (const key of Object.keys(input)) if (!fieldsByName.has(key)) throw new Error(`Unknown input field ${key}.`);
  for (const field of fields) {
    if (Object.hasOwn(input, field.name)) validateField(field, input[field.name]);
    else if (requireAll && field.required) throw new Error(`${field.label} is required.`);
  }
}

export function planRuns(schema: Schema, input: RecordValue, batch?: { field: string; values: string[] }, byteLimit = maxInputBytes,
  allowSelectorOnly = false): RecordValue[] {
  const fields = formFields(schema);
  if (batch) {
    const field = fields.find(entry => entry.name === batch.field);
    if (!field?.identifier || field.schema.type !== 'string') throw new Error('Separate runs require a single-identifier input.');
    const values = batch.values.map(value => value.trim()).filter(Boolean);
    if (!values.length || values.length > maxScalarRuns) throw new Error(`Enter 1 to ${maxScalarRuns} identifiers for separate runs.`);
    return values.map(value => planRuns(schema, { ...input, [batch.field]: value }, undefined, byteLimit, allowSelectorOnly)[0]!);
  }
  validateFields(schema, input, true);
  const { sourceData, sourceHtml, sourceProvider } = input;
  if ([sourceData, sourceHtml, sourceProvider].filter(value => value !== undefined).length > 1) throw new Error('Choose one source per run.');
  if (sourceProvider === 'nyc_open_data') {
    const ids = input['job_id'];
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 10 || ids.some(id => typeof id !== 'string' || !/^[1-9]\d{0,11}$/.test(id.trim()))) {
      throw new Error('Enter 1–10 numeric NYC Job IDs.');
    }
  } else if (sourceProvider !== 'wikidata_company' && sourceData === undefined && (typeof sourceHtml !== 'string' || !sourceHtml.trim()) &&
    !(allowSelectorOnly && sourceHtml === undefined && sourceProvider === undefined)) {
    throw new Error('Add an authorized source before running this Actor.');
  }
  if (new TextEncoder().encode(JSON.stringify(input)).byteLength > byteLimit) {
    throw new Error(`Input exceeds ${byteLimit / (1024 * 1024)} MiB. Split it into smaller runs.`);
  }
  return [input];
}
import { profileKey } from '@linkedin-actors/core/profile-identifier';

