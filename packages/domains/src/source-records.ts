import { ActorError, type Row } from '@linkedin-actors/core';

export function object(value: unknown): Row | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? value as Row
        : undefined;
}

export function text(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function lookupText(value: unknown): string | undefined {
    return text(value)?.normalize('NFKC').toLowerCase();
}

export function positiveId(value: unknown): string | undefined {
    const id = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : text(value);
    return id && /^[1-9]\d*$/.test(id) ? id : undefined;
}

export function linkedInUrl(value: string): URL | undefined {
    try {
        const url = new URL(value);
        const host = url.hostname.toLowerCase();
        if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
            (host === 'linkedin.com' || host.endsWith('.linkedin.com'))) return url;
    } catch {
        return undefined;
    }
    return undefined;
}

export function field(row: Row, ...aliases: string[]): unknown {
    for (const key of aliases) {
        if (Object.hasOwn(row, key) && row[key] !== undefined) return row[key];
    }
    return undefined;
}

export function selectFields(row: Row, fields: Record<string, readonly string[]>): Row {
    const selected: Row = {};
    for (const [key, aliases] of Object.entries(fields)) {
        const value = field(row, key, ...aliases);
        if (value !== undefined) selected[key] = value;
    }
    return selected;
}

export function integerInput(value: unknown, name: string, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
    if (value === undefined) return fallback;
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max) return value;
    throw new ActorError('INVALID_INPUT', `${name} must be an integer from 1 to ${max}`);
}

export function option<Input extends string>(value: unknown, name: string, alternatives: readonly Input[]): Input | undefined {
    if (value === undefined || value === '') return undefined;
    for (const alternative of alternatives) {
        if (value === alternative) return alternative;
    }
    throw new ActorError('INVALID_INPUT', `${name} is not a supported option`);
}

export interface TargetIdentifier {
    id: string;
    submitted: string;
}

export function targets(
    value: unknown,
    name: string,
    maximum: number,
    identify: (value: unknown) => string | undefined,
): TargetIdentifier[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > maximum) {
        throw new ActorError('INVALID_INPUT', `${name} must contain 1 to ${maximum} identifiers`);
    }
    const identified = new Map<string, TargetIdentifier>();
    let submittedCount = 0;
    for (const raw of value as unknown[]) {
        if (typeof raw !== 'string') throw new ActorError('INVALID_INPUT', `${name} must contain string identifiers`);
        for (const entry of raw.split(',')) {
            submittedCount += 1;
            if (submittedCount > maximum) throw new ActorError('INVALID_INPUT', `${name} may contain at most ${maximum} identifiers`);
            const submitted = entry.trim();
            const id = identify(submitted);
            if (!id) throw new ActorError('INVALID_INPUT', `${name} contains an invalid identifier`);
            if (!identified.has(id)) identified.set(id, { id, submitted });
        }
    }
    return [...identified.values()];
}

export function timestamp(value: unknown): number | undefined {
    const nested = object(value);
    const candidate = nested ? field(nested, 'timestamp', 'date') : value;
    if (typeof candidate === 'number' && Number.isSafeInteger(candidate)) return candidate;
    if (typeof candidate !== 'string') return undefined;
    const date = candidate.trim();
    // Treat a supplied ISO datetime with no offset as UTC. Never translate relative prose to a timestamp.
    if (!/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(date)) return undefined;
    const normalized = date.includes(' ') ? date.replace(' ', 'T') : date;
    const milliseconds = Date.parse(normalized.includes('T') && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
        ? `${normalized}Z` : normalized);
    return Number.isNaN(milliseconds) ? undefined : milliseconds;
}

export function descending(left: number | undefined, right: number | undefined): number {
    if (left === right) return 0;
    if (left === undefined) return 1;
    if (right === undefined) return -1;
    return right - left;
}

export function page<RowType>(rows: readonly RowType[], number: number, limit: number): RowType[] {
    if (number - 1 > Math.floor(rows.length / limit)) return [];
    const start = (number - 1) * limit;
    return rows.slice(start, start + limit);
}
