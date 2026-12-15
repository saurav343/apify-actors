import { createHash } from 'node:crypto';
import { ActorError, records, type Handler, type Row } from '@linkedin-actors/core';
import { profileKey, profileLabel } from '@linkedin-actors/core/profile-identifier';
import { field, selectFields } from './source-records.ts';

interface Post {
    readonly row: Row;
    readonly id: string;
    readonly date: number;
}

interface SearchTerm {
    readonly text: string;
    readonly exactPattern?: RegExp;
}

const pageSize = 100;
const maxTargets = 1000;
const maxTotalPosts = 10_000;
const dayMs = 86_400_000;
const dateWindows = new Map([
    ['past-1h', 3_600_000],
    ['past-24h', dayMs],
    ['past-week', 7 * dayMs],
    ['past-month', 30 * dayMs],
]);

function object(value: unknown): Row | undefined {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? value as Row
        : undefined;
}

function text(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function numericId(value: unknown): string | undefined {
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
    const raw = text(value);
    return raw && /^\d+$/.test(raw) ? raw : undefined;
}

function linkedinPath(raw: string): string | undefined {
    // A LinkedIn path is an identifier here. This handler never opens the URL.
    if (!/^(?:https?:\/\/)?(?:[\w-]+\.)*linkedin\.com\//i.test(raw)) return undefined;
    try {
        const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        if (url.username || url.password || url.port) return undefined;
        return decodeURIComponent(url.pathname).replace(/\/$/, '');
    } catch {
        return undefined;
    }
}

export { isPublicIpAddress, resolveLinkedInShortPostUrl, resolvePostInputShortLinks, shortPostUrl, type HostLookup, type ShortLinkResolution } from './short-link.ts';

/** Parse an exact post identity without converting long LinkedIn IDs to a number. */
export function postIdentifier(value: unknown): string | undefined {
    const direct = numericId(value);
    if (direct !== undefined) return direct;
    const raw = text(value);
    if (raw === undefined) return undefined;
    const urn = raw.match(/^urn:li:(?:activity|share|ugcPost):(\d+)$/i);
    if (urn) return urn[1];
    const path = linkedinPath(raw);
    return path?.match(/^\/feed\/update\/urn:li:(?:activity|share|ugcPost):(\d+)$/i)?.[1]
        ?? path?.match(/^\/posts\/[^/]+[-_](?:activity|share|ugcPost)-(\d+)(?:-[^/]+)?$/i)?.[1];
}

function folded(value: string): string {
    return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
}

function ownerIdentifier(value: unknown, kind: 'profile' | 'company'): string | undefined {
    if (kind === 'profile') {
        const key = profileKey(value);
        return key === undefined ? undefined : profileLabel(key);
    }
    const raw = text(value);
    if (raw === undefined) return numericId(value);
    const path = linkedinPath(raw);
    if (path !== undefined) {
        const pattern = /^\/company\/([\p{L}\p{N}][\p{L}\p{N}_.-]*)(?:\/(?:home|about|posts|jobs|people|life|events|videos|mycompany))?$/iu;
        const match = path.match(pattern)?.[1];
        return match === undefined ? undefined : folded(match);
    }
    const id = raw.match(/^urn:li:(?:organization|company|fsd_company):(\d+)$/i)?.[1];
    return id ?? (/^[\p{L}\p{M}\p{N} .&'’_()-]+$/u.test(raw) ? folded(raw) : undefined);
}

function identifiers(
    value: unknown,
    name: string,
    parse: (part: unknown) => string | undefined,
): string[] {
    if (!Array.isArray(value) || value.length === 0 || value.some((part) => typeof part !== 'string')) {
        throw new ActorError('INVALID_INPUT', `${name} must be a nonempty array of strings.`);
    }
    const entries = value.flatMap((part: string) => part.split(','));
    if (entries.length > maxTargets) {
        throw new ActorError('INVALID_INPUT', `${name} accepts at most ${maxTargets} identifiers.`);
    }
    return [...new Set(entries.map((entry) => requireIdentifier(entry, name, parse)))];
}

function requireIdentifier(
    value: unknown,
    name: string,
    parse: (part: unknown) => string | undefined,
): string {
    const id = parse(value);
    if (id === undefined) throw new ActorError('INVALID_INPUT', `Invalid ${name} identifier.`);
    return id;
}

function boundedInt(value: unknown, name: string, max: number, fallback: number): number {
    if (value === undefined) return fallback;
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max) return value;
    throw new ActorError('INVALID_INPUT', `${name} must be an integer from 1 to ${max}.`);
}

function postDate(row: Row): number {
    const raw = row['posted_at'] ?? row['created_at'] ?? row['postedAt'] ?? row['createdAt'];
    const dateFields = object(raw);
    const candidates = [dateFields?.['timestamp'], raw, row['timestamp']];
    const timestamp = candidates.find((value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0);
    if (timestamp !== undefined) return timestamp;
    const date = text(dateFields?.['date']) ?? text(raw);
    // A date with a time and no explicit offset cannot be ordered reliably across time zones.
    if (date === undefined || !/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d\d:\d\d))?$/i.test(date)) return -1;
    const parsed = Date.parse(date);
    return Number.isFinite(parsed) ? parsed : -1;
}

const postIdentityFields = ['id', 'post_id', 'urn', 'full_urn', 'url'] as const;

function postAliases(row: Row): string[] {
    return postIdentityFields.map((name) => postIdentifier(row[name])).filter((id): id is string => id !== undefined);
}

function indexPosts(rows: Row[]): { posts: Post[]; byId: Map<string, Post> } {
    const byId = new Map<string, Post>();
    const posts: Post[] = [];
    for (const row of rows) {
        const ids = postAliases(row);
        const [id] = ids;
        if (id === undefined) {
            throw new ActorError('INVALID_SOURCE_DATA', 'Each source post requires a numeric LinkedIn post ID, post URN, or recognizable LinkedIn post URL.');
        }
        const existing = ids.flatMap((alias) => {
            const post = byId.get(alias);
            return post === undefined ? [] : [post];
        });
        if (new Set(existing).size > 1) {
            throw new ActorError('INVALID_SOURCE_DATA', 'A source post combines identifiers from distinct records.');
        }
        const post = existing[0] ?? { row, id, date: postDate(row) };
        if (existing.length === 0) posts.push(post);
        for (const alias of ids) byId.set(alias, post);
    }
    return { posts, byId };
}

function ownerIds(row: Row, kind: 'profile' | 'company'): Set<string> {
    const author = object(row['author']);
    const company = object(row['company']);
    const values = kind === 'profile'
        ? [row['profile_username'], row['profile_url'], author?.['username'], author && field(author, 'profile_url', 'profileUrl')]
        : [row['company_id'], row['company_urn'], row['company_slug'], row['company_name'], row['company_url'],
            company?.['id'], company?.['urn'], company?.['slug'], company?.['name'], company?.['url']];
    return new Set(values.map((value) => ownerIdentifier(value, kind)).filter((id): id is string => id !== undefined));
}

function selectOwned(posts: Post[], targets: string[], kind: 'profile' | 'company'): Map<string, Post[]> {
    const byOwner = new Map<string, Post[]>(targets.map((id) => [id, []]));
    for (const post of posts) {
        for (const id of ownerIds(post.row, kind)) byOwner.get(id)?.push(post);
    }
    return byOwner;
}

function recent(left: Post, right: Post): number {
    return right.date - left.date || left.id.localeCompare(right.id, 'en');
}

function top(left: Post, right: Post): number {
    const reactions = (post: Post) => {
        const count = object(post.row['stats'])?.['total_reactions'];
        return typeof count === 'number' && Number.isFinite(count) && count >= 0 ? count : -1;
    };
    return reactions(right) - reactions(left) || recent(left, right);
}

function fields(row: Row, names: readonly string[]): Row {
    return Object.fromEntries(names.filter((name) => row[name] !== undefined).map((name) => [name, row[name]]));
}

function outputPost({ id, row }: Post): Row {
    return {
        ...fields(row, ['url', 'text', 'full_urn', 'posted_at', 'created_at', 'post_type', 'type',
            'author', 'stats', 'media', 'article', 'document', 'reshared_post', 'company_id', 'company_name', 'company']),
        urn: row['urn'] === undefined ? id : row['urn'],
    };
}

function normalizeAuthor(row: Row): unknown {
    const value = row['author'];
    const author = object(value);
    if (!author) return value;
    return { ...author, ...selectFields(author, {
        first_name: ['firstName'], last_name: ['lastName'], name: ['full_name', 'fullName'],
        profile_url: ['profileUrl'], profile_picture: ['profilePicture', 'profile_picture_url', 'profilePictureUrl'],
    }) };
}

function profilePostFields(row: Row): Row {
    const projected = selectFields(row, { posted_at: ['created_at', 'postedAt', 'createdAt'], post_type: ['type'] });
    if (row['author'] !== undefined) projected['author'] = normalizeAuthor(row);
    return projected;
}

function outputProfilePost(post: Post): Row {
    const row = post.row;
    const result = { ...outputPost(post), ...profilePostFields(row) };
    const reshare = object(row['reshared_post']);
    if (reshare) result['reshared_post'] = { ...reshare, ...profilePostFields(reshare) };
    return result;
}

function offsetPage(posts: Post[], input: Row, limit: number): Post[] {
    const page = boundedInt(input['page_number'], 'page_number', Number.MAX_SAFE_INTEGER, 1);
    const offset = (page - 1) * limit;
    return offset >= posts.length ? [] : posts.slice(offset, offset + limit);
}

function pageToken(profile: string, posts: Post[], limit: number, nextPage: number): string {
    const signature = createHash('sha256').update(JSON.stringify([profile, limit, nextPage, posts.map(({ id }) => id)])).digest('base64url');
    return `v1.${signature}`;
}

function profilePage(posts: Post[], profile: string, input: Row): { posts: Row[]; pagination_token: string | null } {
    const total = input['total_posts'];
    if (total !== undefined) {
        return {
            posts: posts.slice(0, boundedInt(total, 'total_posts', maxTotalPosts, pageSize)).map(outputProfilePost),
            pagination_token: null,
        };
    }
    const limit = boundedInt(input['limit'], 'limit', pageSize, pageSize);
    const page = boundedInt(input['page_number'], 'page_number', Number.MAX_SAFE_INTEGER, 1);
    if (page > 1 && input['pagination_token'] !== pageToken(profile, posts, limit, page)) {
        throw new ActorError('INVALID_INPUT', 'Use the token from the previous page for this profile, page size, and post ordering.');
    }
    return {
        posts: offsetPage(posts, input, limit).map(outputProfilePost),
        pagination_token: page * limit < posts.length ? pageToken(profile, posts, limit, page + 1) : null,
    };
}

export const companyPostsBatch: Handler = (input, source) => {
    const targets = identifiers(input['company_names'], 'company_names', (value) => ownerIdentifier(value, 'company'));
    const limit = boundedInt(input['limit'], 'limit', pageSize, pageSize);
    const { posts } = indexPosts(records(source, 'posts'));
    const byOwner = selectOwned(posts, targets, 'company');
    return targets.map((company) => ({
        company_name: company,
        posts: (byOwner.get(company) ?? []).sort(recent).slice(0, limit).map(outputPost),
    }));
};

export const profilePosts: Handler = (input, source) => {
    const profile = requireIdentifier(input['username'], 'username', (value) => ownerIdentifier(value, 'profile'));
    const { posts } = indexPosts(records(source, 'posts'));
    const selected = posts.filter((post) => ownerIds(post.row, 'profile').has(profile)).sort(recent);
    return [{ success: true, message: 'Processed authorized source posts', data: profilePage(selected, profile, input) }];
};

export const massProfilePosts: Handler = (input, source) => {
    const targets = identifiers(input['usernames'], 'usernames', (value) => ownerIdentifier(value, 'profile'));
    const { posts } = indexPosts(records(source, 'posts'));
    const byOwner = selectOwned(posts, targets, 'profile');
    return targets.map((profile) => {
        const page = profilePage((byOwner.get(profile) ?? []).sort(recent), profile, input);
        return { username: profile, posts: page.posts, metadata: { pagination_token: page.pagination_token } };
    });
};

function queryGroups(keyword: unknown): SearchTerm[][] {
    const query = text(keyword);
    if (query === undefined) return [];
    if ((query.match(/"/g)?.length ?? 0) % 2 !== 0) throw new ActorError('INVALID_INPUT', 'keyword contains an unclosed quotation mark.');
    let group: string[] = [];
    const groups = [group];
    for (const term of query.match(/"[^"]*"|[^\s"]+/gu) ?? []) {
        if (term === 'OR') {
            group = [];
            groups.push(group);
        } else if (term !== 'AND') {
            group.push(term);
        }
    }
    if (groups.some((terms) => terms.length === 0 || terms.some((term) => /^"\s*"$/u.test(term)))) {
        throw new ActorError('INVALID_INPUT', 'keyword requires search terms on both sides of OR.');
    }
    return groups.map((terms) => terms.map((term) => {
        if (!term.startsWith('"')) return { text: folded(term) };
        const phrase = folded(term.slice(1, -1));
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return { text: phrase, exactPattern: new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${escaped}(?![\\p{L}\\p{M}\\p{N}_])`, 'u') };
    }));
}

function relevance(row: Row, groups: SearchTerm[][]): number {
    if (groups.length === 0) return 0;
    const article = object(row['article']);
    const content = folded([row['text'], article?.['title'], article?.['subtitle']].map(text).filter(Boolean).join(' '));
    let score = 0;
    for (const group of groups) {
        let weight = 0;
        for (const term of group) {
            const matches = term.exactPattern?.test(content) ?? content.includes(term.text);
            if (!matches) { weight = 0; break; }
            weight += term.exactPattern ? 2 : 1;
        }
        score = Math.max(score, weight);
    }
    return score || -1;
}

function csvFilter(value: unknown, name: string, parse: (item: unknown) => string | undefined): Set<string> {
    const raw = text(value);
    if (raw === undefined) return new Set();
    return new Set(raw.split(',').map((entry) => requireIdentifier(entry, name, parse)));
}

function organizationId(value: unknown): string | undefined {
    return numericId(value) ?? text(value)?.match(/^urn:li:(?:organization|company|fsd_company):(\d+)$/i)?.[1];
}

function industryId(value: unknown): string | undefined {
    return numericId(value) ?? text(value)?.match(/^urn:li:industry:(\d+)$/i)?.[1];
}

function memberId(value: unknown): string | undefined {
    const raw = text(value);
    if (raw === undefined) return undefined;
    if (/^[A-Za-z0-9_-]+$/.test(raw)) return raw;
    return raw.match(/^urn:li:(?:member|person|fsd_profile|fs_miniProfile):([A-Za-z0-9_-]+)$/i)?.[1];
}

function accepts(filter: Set<string>, values: unknown[], parse: (item: unknown) => string | undefined): boolean {
    return filter.size === 0 || values.flat().some((item) => {
        const id = parse(item);
        return id !== undefined && filter.has(id);
    });
}

export const postsSearch: Handler = (input, source) => {
    const groups = queryGroups(input['keyword']);
    const organizations = csvFilter(input['company_urns'], 'company_urns', organizationId);
    const employer = csvFilter(input['author_company_urns'], 'author_company_urns', organizationId);
    const industry = csvFilter(input['author_industry_urns'], 'author_industry_urns', industryId);
    const member = csvFilter(input['member_urns'], 'member_urns', memberId);
    const title = folded(text(input['author_job_title']) ?? '');
    const dateFilter = text(input['date_filter']);
    const window = dateFilter === undefined ? undefined : dateWindows.get(dateFilter);
    if (dateFilter !== undefined && window === undefined) throw new ActorError('INVALID_INPUT', 'Unsupported date_filter.');
    const now = Date.now();
    const cutoff = window === undefined ? undefined : now - window;
    const { posts } = indexPosts(records(source, 'posts'));
    const ranked = posts.flatMap((post) => {
        const row = post.row;
        const author = object(row['author']);
        const actualTitle = folded(text(row['author_job_title'] ?? author?.['job_title']) ?? '');
        if (cutoff !== undefined && (post.date < cutoff || post.date > now)) return [];
        if (title && !actualTitle.includes(title)) return [];
        if (!accepts(organizations, [...ownerIds(row, 'company')], organizationId)) return [];
        if (!accepts(employer, [row['author_company_urns'], row['author_company_urn'], row['author_company_id'],
            author?.['company_urns'], author?.['company_urn'], author?.['company_id']], organizationId)) return [];
        if (!accepts(industry, [row['author_industry_urns'], row['author_industry_urn'], row['author_industry_id'],
            author?.['industry_urns'], author?.['industry_urn'], author?.['industry_id']], industryId)) return [];
        if (!accepts(member, [row['member_urn'], author?.['member_urn'], author?.['member_id'], author?.['urn']], memberId)) return [];
        const score = relevance(row, groups);
        return score < 0 ? [] : [{ post, score }];
    });
    ranked.sort((left, right) => input['sort_type'] === 'date_posted'
        ? recent(left.post, right.post)
        : right.score - left.score || recent(left.post, right.post));

    const matches = ranked.map(({ post }) => post);
    const selected = input['total_posts'] === undefined
        ? offsetPage(matches, input, boundedInt(input['limit'], 'limit', 50, 50))
        : matches.slice(0, boundedInt(input['total_posts'], 'total_posts', maxTotalPosts, 50));
    return selected.map(outputPost);
};

export const companyPosts: Handler = (input, source) => {
    const company = requireIdentifier(input['company_name'], 'company_name', (value) => ownerIdentifier(value, 'company'));
    const { posts } = indexPosts(records(source, 'posts'));
    const selected = posts.filter((post) => ownerIds(post.row, 'company').has(company))
        .sort(input['sort'] === 'top' ? top : recent);
    return offsetPage(selected, input, boundedInt(input['limit'], 'limit', pageSize, pageSize)).map(outputPost);
};

function postDetails({ id, row }: Post): Row {
    const core: Row = { id, ...fields(row, ['url', 'text']) };
    const created = field(row, 'created_at', 'posted_at', 'createdAt', 'postedAt');
    const kind = field(row, 'type', 'post_type');
    if (created !== undefined) core['created_at'] = created;
    if (kind !== undefined) core['type'] = kind;

    const result: Row = { post: core, ...fields(row, ['stats', 'article', 'document', 'reshared_post']) };
    if (row['author'] !== undefined) result['author'] = normalizeAuthor(row);
    if (row['media'] !== undefined) {
        result['media'] = row['media'] === null || Array.isArray(row['media']) ? row['media'] : [row['media']];
    }
    const stats = object(row['stats']);
    if (stats?.['shares'] === undefined && stats?.['reposts'] !== undefined) {
        result['stats'] = { ...stats, shares: stats['reposts'] };
    }
    return result;
}

function detailSource(row: Row): Row {
    const post = object(row['post']);
    if (!post) return row;
    const outerId = postIdentifier(row['id']) ?? postIdentifier(row['post_id']);
    const innerId = postIdentifier(post['id']) ?? postIdentifier(post['post_id']);
    const outerIds = postAliases(row);
    const innerIds = postAliases(post);
    const explicitConflict = outerId !== undefined && innerId !== undefined && outerId !== innerId;
    const disjointAliases = outerIds.length > 0 && innerIds.length > 0 && !outerIds.some((id) => innerIds.includes(id));
    if (explicitConflict || disjointAliases) {
        throw new ActorError('INVALID_SOURCE_DATA', 'Nested source post identifiers conflict with the surrounding record.');
    }
    return { ...post, ...row };
}

export const postDetail: Handler = (input, source) => {
    const targets = identifiers(input['post_urls'], 'post_urls', postIdentifier);
    const { byId } = indexPosts(records(source, 'posts').map(detailSource));
    const selected = new Set<Post>();
    for (const id of targets) {
        const post = byId.get(id);
        if (post !== undefined) selected.add(post);
    }
    return [...selected].map(postDetails);
};
