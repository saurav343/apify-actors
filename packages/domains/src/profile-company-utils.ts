import { ActorError, type Row } from '@linkedin-actors/core';

export type Shape = { readonly [key: string]: Field };
type Field = 'string' | 'boolean' | 'number' | 'scalar' | 'url' | Shape | readonly [Field];

export function object(value: unknown): Row | undefined {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
}

export function string(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function normalized(value: string): string {
    return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
}

export function textInput(value: unknown, name: string, required = false): string {
    if (value === undefined && !required) return '';
    if (typeof value !== 'string' || value.length > 512 || (required && !value.trim())) {
        throw new ActorError('INVALID_INPUT', `${name} must be ${required ? 'a nonempty' : 'a'} string of at most 512 characters.`);
    }
    return value.trim();
}

export function listInput(value: unknown, name: string, max: number): string[] {
    if (!Array.isArray(value) || !value.length || value.length > max) {
        throw new ActorError('INVALID_INPUT', `${name} must contain between 1 and ${max} identifiers.`);
    }
    return value.map((item) => textInput(item, name, true));
}

export function integerInput(value: unknown, name: string, fallback: number, max: number): number {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > max) {
        throw new ActorError('INVALID_INPUT', `${name} must be an integer between 1 and ${max}.`);
    }
    return value;
}

function projected(value: unknown, field: Field): unknown {
    if (value === null) return null;
    if (typeof field === 'string') {
        if (field === 'url' && typeof value === 'string') {
            try {
                const url = new URL(value);
                return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? value : undefined;
            } catch {
                return undefined;
            }
        }
        if (field === 'scalar' && ['string', 'boolean', 'number'].includes(typeof value)) return value;
        return typeof value === field ? value : undefined;
    }
    if (Array.isArray(field)) {
        return Array.isArray(value)
            ? value.map((item) => projected(item, field[0] as Field)).filter((item) => item !== undefined)
            : undefined;
    }
    const row = object(value);
    return row === undefined ? undefined : project(row, field as Shape);
}

export function project(row: Row, shape: Shape): Row {
    const output: Row = {};
    for (const [name, field] of Object.entries(shape)) {
        if (!Object.hasOwn(row, name)) continue;
        const value = projected(row[name], field);
        if (value !== undefined) output[name] = value;
    }
    return output;
}

export function assignAliases(row: Row, aliases: Readonly<Record<string, readonly string[]>>): Row {
    const output = { ...row };
    for (const [field, options] of Object.entries(aliases)) {
        if (Object.hasOwn(output, field)) continue;
        const alias = options.find((name) => Object.hasOwn(row, name));
        if (alias !== undefined) output[field] = row[alias];
    }
    return output;
}

const companySubpaths = new Set(['home', 'about', 'posts', 'jobs', 'people', 'life', 'events', 'videos', 'mycompany']);

function linkedinPath(value: string, prefix: 'in' | 'company'): string | undefined {
    const urlLike = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:[a-z0-9-]+\.)*linkedin\.com\/)/iu.test(value);
    if (!urlLike) return undefined;
    let url: URL;
    try {
        url = new URL(value.includes('://') ? value : `https://${value}`);
    } catch {
        return undefined;
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
        !/^(?:[a-z0-9-]+\.)*linkedin\.com$/iu.test(url.hostname)) return undefined;
    const [, type, encodedId, ...rest] = url.pathname.split('/');
    const hasAllowedSubpath = prefix === 'company' && rest.length >= 1 &&
        companySubpaths.has(rest[0]!.toLowerCase()) && rest.slice(1).every((segment) => !segment);
    if (type !== prefix || !encodedId || (rest.some(Boolean) && !hasAllowedSubpath)) return undefined;
    try {
        const id = decodeURIComponent(encodedId);
        return /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(id) ? id : undefined;
    } catch {
        return undefined;
    }
}

export const companySlug = (value: string): string | undefined => linkedinPath(value, 'company');

export function companyKey(value: unknown): string | undefined {
    const text = typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? String(value) : string(value);
    if (!text) return undefined;
    const urn = /^urn:li:(?:company|organization):(\d+)$/iu.exec(text)?.[1];
    if (urn !== undefined || /^\d+$/u.test(text)) return `id:${urn ?? text}`;
    const wd = /^wikidata:(q\d+)$/iu.exec(text)?.[1];
    if (wd !== undefined) return `wikidata:${wd.toLowerCase()}`;
    const slug = companySlug(text);
    if (slug !== undefined) return /^\d+$/u.test(slug) ? `id:${slug}` : `company:${normalized(slug)}`;
    if (/^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,&()'’+_-]*$/u.test(text)) return `company:${normalized(text)}`;
    return undefined;
}

export function keys(values: readonly unknown[], keyOf: (value: unknown) => string | undefined): string[] {
    return [...new Set(values.map(keyOf).filter((key): key is string => key !== undefined))];
}

export function identifierLabel(key: string): string {
    return key.slice(key.indexOf(':') + 1);
}

export function entityIndex(rows: Row[], aliases: (row: Row) => string[], matches?: (left: Row, right: Row) => boolean) {
    const index = new Map<string, Row | null>();
    for (const row of rows) {
        const [identity, ...others] = aliases(row);
        if (identity === undefined) continue;
        const earlier = index.get(identity);
        const canonical = earlier && (!matches || matches(earlier, row)) ? earlier : row;
        for (const key of [identity, ...others]) {
            const prior = index.get(key);
            index.set(key, prior === undefined || prior === canonical ? canonical : null);
        }
    }
    return (key: string): Row | undefined => {
        const row = index.get(key);
        if (row === null) throw new ActorError('AMBIGUOUS_IDENTIFIER', 'The identifier matches more than one authorized entity.');
        return row;
    };
}

export function words(input: string): string {
    return normalized(input).normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
        .normalize('NFC').match(/[\p{L}\p{M}\p{N}+#]+/gu)?.join(' ') ?? '';
}

export function includesWords(value: unknown, query: string): boolean {
    const text = string(value);
    if (!text) return false;
    const needle = words(query);
    return needle !== '' && ` ${words(text)} `.includes(` ${needle} `);
}
