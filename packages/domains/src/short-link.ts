import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { ActorError, isRow, type Row } from '@linkedin-actors/core';
import { postIdentifier } from './posts.ts';

const shortPostPath = /^\/(?:(?:p|g|e)\/)?[A-Za-z0-9_-]{3,64}\/?$/u;
const maxRedirectHops = 3;
const maxShortLinksPerRequest = 20;
const cacheTtlMs = 5 * 60_000;
const maxCacheEntries = 64;
const requestTimeoutMs = 5_000;
const userAgent = 'ActorStudioLinkResolver/0.1';

const postFieldByActor = new Map<string, { field: 'post_urls' | 'postIds'; maxIdentifiers: number }>([
    ['13-post-detail', { field: 'post_urls', maxIdentifiers: 1000 }],
    ['17-post-reactions', { field: 'post_urls', maxIdentifiers: 1000 }],
    ['19-post-engagements', { field: 'postIds', maxIdentifiers: 500 }],
    ['20-post-reshares', { field: 'post_urls', maxIdentifiers: 1000 }],
]);

export interface ShortLinkResolution {
    readonly submitted: string;
    readonly resolvedUrl: string;
    readonly postId: string;
}

export type HostLookup = (hostname: string) => Promise<readonly string[]>;

const cache = new Map<string, { resolvedUrl: string; postId: string; expiresAt: number }>();

function defaultLookup(hostname: string): Promise<readonly string[]> {
    return lookup(hostname, { all: true, verbatim: true }).then((records) => records.map((entry) => entry.address));
}

function parseIpv4(address: string): number | undefined {
    const parts = address.split('.');
    if (parts.length !== 4) return undefined;
    let value = 0;
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return undefined;
        const octet = Number(part);
        if (octet > 255) return undefined;
        value = value * 256 + octet;
    }
    return value;
}

function isPublicIpv4(value: number): boolean {
    const a = (value >>> 24) & 0xff;
    const b = (value >>> 16) & 0xff;
    const c = (value >>> 8) & 0xff;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 192 && b === 88 && c === 99) return false;
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
}

function parseIpv6(address: string): bigint | undefined {
    const zoneIndex = address.indexOf('%');
    const clean = (zoneIndex === -1 ? address : address.slice(0, zoneIndex)).toLowerCase();
    const halves = clean.split('::');
    if (halves.length > 2) return undefined;
    const expandGroup = (side: string): number[] | undefined => {
        if (!side) return [];
        const tokens = side.split(':');
        const words: number[] = [];
        for (const [index, token] of tokens.entries()) {
            if (token.includes('.')) {
                if (index !== tokens.length - 1) return undefined;
                const ipv4 = parseIpv4(token);
                if (ipv4 === undefined) return undefined;
                words.push((ipv4 >>> 16) & 0xffff, ipv4 & 0xffff);
            } else {
                if (!/^[0-9a-f]{1,4}$/.test(token)) return undefined;
                words.push(Number.parseInt(token, 16));
            }
        }
        return words;
    };
    const left = expandGroup(halves[0] ?? '');
    const right = halves.length === 2 ? expandGroup(halves[1] ?? '') : [];
    if (!left || !right) return undefined;
    const missing = halves.length === 2 ? 8 - left.length - right.length : 0;
    if ((halves.length === 1 && left.length !== 8) || (halves.length === 2 && missing < 1)) return undefined;
    const words = [...left, ...Array<number>(missing).fill(0), ...right];
    let result = 0n;
    for (const word of words) result = (result << 16n) | BigInt(word);
    return result;
}

/** Determine whether an IP literal belongs to the global public address space. */
export function isPublicIpAddress(address: string): boolean {
    const family = isIP(address);
    if (family === 4) {
        const value = parseIpv4(address);
        return value !== undefined && isPublicIpv4(value);
    }
    if (family !== 6) return false;
    const value = parseIpv6(address);
    if (value === undefined) return false;
    if (value <= 1n) return false;
    // Check IPv4-mapped (::ffff:0:0/96) and NAT64 well-known prefix (64:ff9b::/96).
    const prefix96 = value >> 32n;
    if (prefix96 === 0xffffn || prefix96 === 0x0064ff9bn << 64n) {
        return isPublicIpv4(Number(value & 0xffff_ffffn));
    }
    const top16 = Number(value >> 112n);
    if ((top16 & 0xfe00) === 0xfc00 || (top16 & 0xffc0) === 0xfe80 || (top16 & 0xff00) === 0xff00) return false;
    if (top16 === 0x2002 || (value >> 96n) === 0x20010db8n || (value >> 100n) === 0x2001001n) return false;
    if ((value >> 64n) === 0x01000000_00000000n) return false;
    return true;
}

/** Recognize a safe LinkedIn `lnkd.in` post short link without accepting unverified tokens as post IDs. */
export function shortPostUrl(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 256) return undefined;
    const candidate = /^lnkd\.in\//i.test(trimmed) ? `https://${trimmed}` : trimmed;
    let url: URL;
    try {
        url = new URL(candidate);
    } catch {
        return undefined;
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return undefined;
    if (url.hostname.toLowerCase() !== 'lnkd.in' || !shortPostPath.test(url.pathname)) return undefined;
    return `https://lnkd.in${url.pathname}`;
}

function canonicalLinkedInDestination(location: string, current: URL): { kind: 'short'; url: string } | { kind: 'post'; url: string; postId: string } | undefined {
    let target: URL;
    try {
        target = new URL(location, current);
    } catch {
        return undefined;
    }
    if (target.protocol !== 'https:' || target.username || target.password || target.port) return undefined;
    const host = target.hostname.toLowerCase();
    if (host === 'lnkd.in') {
        const nextShort = shortPostUrl(target.href);
        return nextShort ? { kind: 'short', url: nextShort } : undefined;
    }
    if (host === 'linkedin.com' || (host.endsWith('.linkedin.com') && !host.includes('..'))) {
        // Never request the LinkedIn page; validate and strip tracking query params before normalizing.
        const canonical = `${target.origin}${target.pathname}`;
        const postId = postIdentifier(canonical);
        return postId ? { kind: 'post', url: canonical, postId } : undefined;
    }
    return undefined;
}

async function assertPublicHost(hostname: string, lookupHost: HostLookup): Promise<void> {
    if (isIP(hostname) !== 0) {
        if (!isPublicIpAddress(hostname)) throw new ActorError('INVALID_INPUT', 'Blocked non-public short-link host.');
        return;
    }
    let addresses: readonly string[];
    try {
        addresses = await lookupHost(hostname);
    } catch {
        throw new ActorError('SHORTLINK_UNAVAILABLE', 'Could not resolve the LinkedIn short-link host.');
    }
    if (!addresses.length || addresses.some((address) => !isPublicIpAddress(address))) {
        throw new ActorError('INVALID_INPUT', 'Blocked non-public short-link destination.');
    }
}

async function probeShortUrl(url: string, fetchShort: typeof fetch): Promise<Response> {
    const init: RequestInit = { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(requestTimeoutMs), headers: { 'User-Agent': userAgent } };
    let response: Response;
    try {
        response = await fetchShort(url, init);
    } catch {
        throw new ActorError('SHORTLINK_UNAVAILABLE', 'LinkedIn short-link resolution timed out or could not connect.');
    }
    if (response.status === 405 || response.status === 501) {
        await response.body?.cancel().catch(() => {});
        try {
            response = await fetchShort(url, { ...init, method: 'GET' });
        } catch {
            throw new ActorError('SHORTLINK_UNAVAILABLE', 'LinkedIn short-link resolution timed out or could not connect.');
        }
    }
    await response.body?.cancel().catch(() => {});
    return response;
}

/** Resolve one verified `lnkd.in` post short link to its canonical LinkedIn post URL via manual redirect inspection only. */
export async function resolveLinkedInShortPostUrl(
    rawUrl: string,
    fetchShort: typeof fetch = fetch,
    lookupHost: HostLookup = defaultLookup,
): Promise<ShortLinkResolution> {
    const startUrl = shortPostUrl(rawUrl);
    if (!startUrl) {
        throw new ActorError('INVALID_INPUT', 'Enter a valid https://lnkd.in/ short link for a LinkedIn post.');
    }
    const useCache = fetchShort === fetch && lookupHost === defaultLookup;
    if (useCache) {
        const cached = cache.get(startUrl);
        if (cached && Date.now() < cached.expiresAt) {
            return { submitted: rawUrl.trim(), resolvedUrl: cached.resolvedUrl, postId: cached.postId };
        }
    }

    const visited = new Set<string>();
    let current = new URL(startUrl);
    for (let hop = 0; hop < maxRedirectHops; hop++) {
        if (visited.has(current.href)) {
            throw new ActorError('INVALID_INPUT', 'LinkedIn short-link redirect loop detected.');
        }
        visited.add(current.href);
        await assertPublicHost(current.hostname, lookupHost);
        const response = await probeShortUrl(current.href, fetchShort);
        if (response.status === 429 || response.status >= 500) {
            throw new ActorError('SHORTLINK_UNAVAILABLE', `LinkedIn short-link service returned HTTP ${response.status}.`);
        }
        const location = response.headers.get('location');
        if (response.status < 300 || response.status >= 400 || !location) {
            throw new ActorError('INVALID_INPUT', 'The LinkedIn short link did not redirect to a canonical LinkedIn post URL.');
        }
        const destination = canonicalLinkedInDestination(location, current);
        if (!destination) {
            throw new ActorError('INVALID_INPUT', 'The LinkedIn short link destination is not a canonical LinkedIn post URL.');
        }
        if (destination.kind === 'post') {
            if (useCache) {
                cache.delete(startUrl);
                if (cache.size >= maxCacheEntries) cache.delete(cache.keys().next().value!);
                cache.set(startUrl, { resolvedUrl: destination.url, postId: destination.postId, expiresAt: Date.now() + cacheTtlMs });
            }
            return { submitted: rawUrl.trim(), resolvedUrl: destination.url, postId: destination.postId };
        }
        current = new URL(destination.url);
    }
    throw new ActorError('INVALID_INPUT', 'The LinkedIn short link exceeded the maximum allowed redirects.');
}

/** Resolve any `lnkd.in` post short URLs present in Actors 13, 17, 19, or 20 input without claiming post acquisition. */
export async function resolvePostInputShortLinks(
    actorId: string,
    input: Row,
    fetchShort: typeof fetch = fetch,
    lookupHost: HostLookup = defaultLookup,
): Promise<{ input: Row; resolvedShortLinks: ShortLinkResolution[] }> {
    const spec = postFieldByActor.get(actorId);
    if (!spec || !isRow(input)) return { input, resolvedShortLinks: [] };
    const rawValues = input[spec.field];
    if (!Array.isArray(rawValues) || rawValues.length === 0 || rawValues.some((entry) => typeof entry !== 'string')) {
        return { input, resolvedShortLinks: [] };
    }
    const splitValues = (rawValues as string[]).map((entry) => entry.split(','));
    const totalParts = splitValues.reduce((sum, parts) => sum + parts.length, 0);
    if (totalParts > spec.maxIdentifiers) return { input, resolvedShortLinks: [] };

    const shortCandidates = new Map<string, string>();
    for (const parts of splitValues) {
        for (const part of parts) {
            const candidate = shortPostUrl(part);
            if (!candidate) continue;
            if (!shortCandidates.has(candidate)) {
                if (shortCandidates.size >= maxShortLinksPerRequest) {
                    throw new ActorError('INVALID_INPUT', `At most ${maxShortLinksPerRequest} distinct LinkedIn short links are supported per run.`);
                }
                shortCandidates.set(candidate, part.trim());
            }
        }
    }
    if (!shortCandidates.size) return { input, resolvedShortLinks: [] };

    const resolvedByKey = new Map<string, ShortLinkResolution>();
    for (const [key, submitted] of shortCandidates) {
        resolvedByKey.set(key, await resolveLinkedInShortPostUrl(submitted, fetchShort, lookupHost));
    }
    const resolvedShortLinks: ShortLinkResolution[] = [];
    const seen = new Set<string>();
    const updatedValues = splitValues.map((parts) => parts.map((part) => {
        const candidate = shortPostUrl(part);
        if (!candidate) return part;
        const resolution = resolvedByKey.get(candidate)!;
        if (!seen.has(resolution.submitted)) {
            seen.add(resolution.submitted);
            resolvedShortLinks.push(resolution);
        }
        return resolution.resolvedUrl;
    }).join(','));

    return {
        input: { ...input, [spec.field]: updatedValues },
        resolvedShortLinks,
    };
}
