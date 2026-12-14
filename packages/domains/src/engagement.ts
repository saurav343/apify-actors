import { ActorError, records, type Handler, type Row, type SourceData } from '@linkedin-actors/core';
import { profileKey } from '@linkedin-actors/core/profile-identifier';
import { postIdentifier } from './posts.ts';
import {
    descending, field, integerInput, linkedInUrl, object, option, page, positiveId,
    selectFields, targets, text, timestamp, type TargetIdentifier,
} from './source-records.ts';

const reactionTypes = ['ALL', 'LIKE', 'PRAISE', 'EMPATHY', 'APPRECIATION', 'INTEREST'] as const;
const displayReactionTypes = new Map([
    ['CELEBRATE', 'PRAISE'], ['LOVE', 'EMPATHY'], ['SUPPORT', 'APPRECIATION'],
    ['INSIGHTFUL', 'INTEREST'], ['FUNNY', 'ENTERTAINMENT'],
]);

const personFields = {
    name: ['full_name', 'fullName'], first_name: ['firstName'], last_name: ['lastName'],
    headline: [], profile_url: ['profileUrl'], profile_picture: ['profilePicture'],
    profile_pictures: ['profilePictures'], urn: ['member_urn', 'memberUrn'],
};

const commentFields = {
    text: ['comment_text'], posted_at: ['postedAt', 'timestamps', 'created_at', 'createdAt'],
    is_edited: ['isEdited'], is_pinned: ['isPinned'],
    comment_url: ['commentUrl', 'url'], stats: ['comment_stats'],
    media: ['attachments'],
};

const activityPostFields = {
    id: ['post_id', 'postId'], urn: ['full_urn'], url: ['post_url', 'postUrl'],
    text: ['content'], post_type: ['type'], posted_at: ['postedAt', 'timestamps'],
    stats: ['post_stats', 'engagement_stats'], media: ['attachments'],
};

function postReferences(row: Row, preferOriginal = false): unknown[] {
    const post = object(field(row, 'post'));
    const refs = [row['post_id'], row['postId'], row['post_url'], row['postUrl'], row['post_urn']];
    const nested = post ? [post['id'], post['post_id'], post['url'], post['urn'], post['full_urn']] : [];
    if (preferOriginal) {
        const originalPost = object(field(row, 'original_post'));
        const original = [row['original_post_id'], row['original_post_url'], row['originalPostId'],
            originalPost?.['id'], originalPost?.['post_id'], originalPost?.['url'], originalPost?.['urn'], originalPost?.['full_urn']];
        if (original.some((value) => postIdentifier(value))) return original;
    }
    return [...refs, ...nested];
}

function ownerReferences(row: Row, personField: 'reactor' | 'author'): unknown[] {
    const person = object(field(row, personField));
    const explicit = [row['profile_id'], row['profile_url'], row['profile_urn'], row['username'], row['profileId']];
    const additional = personField === 'reactor'
        ? [row['reactor_id'], row['reactor_url'], row['reactor_urn']]
        : [row['author_id'], row['author_url'], row['author_urn']];
    return [...explicit, ...additional, ...(person ? [person['id'], person['urn'], person['username'], person['profile_url'], person['profileUrl']] : [])];
}

function groupTargets(
    rows: readonly Row[],
    requested: readonly TargetIdentifier[],
    references: (row: Row) => readonly unknown[],
    normalize: (value: unknown) => string | undefined,
): Map<string, Row[]> {
    const groups = new Map(requested.map(({ id }) => [id, [] as Row[]]));
    for (const row of rows) {
        const ids = new Set(references(row).map(normalize));
        for (const id of ids) {
            if (id) groups.get(id)?.push(row);
        }
    }
    return groups;
}

function eventId(value: unknown): string | undefined {
    return positiveId(value) ?? text(value);
}

function activityTime(row: Row): number | undefined {
    return timestamp(field(row, 'posted_at', 'postedAt', 'timestamps', 'created_at', 'createdAt', 'timestamp'));
}

function newest(left: Row, right: Row): number {
    return descending(activityTime(left), activityTime(right));
}

function deduplicate(rows: readonly Row[], identify: (row: Row) => string | undefined): Row[] {
    const known = new Set<string>();
    const distinct = [];
    for (const row of rows) {
        const key = identify(row);
        if (key && known.has(key)) continue;
        if (key) known.add(key);
        distinct.push(row);
    }
    return distinct;
}

function reactionKey(row: Row): string | undefined {
    const id = eventId(field(row, 'reaction_id', 'reactionId', 'id', 'event_id'));
    const member = ownerReferences(row, 'reactor').map(profileKey).find(Boolean);
    const post = postReferences(row).map(postIdentifier).find(Boolean);
    return id ?? (member && post ? `${member}:${post}` : undefined);
}

function commentId(row: Row): string | undefined {
    return eventId(field(row, 'comment_id', 'commentId', 'id', 'urn'));
}

function normalizedType(value: unknown): string | undefined {
    const type = text(value)?.toUpperCase();
    return type === undefined ? undefined : displayReactionTypes.get(type) ?? type;
}

function attachPerson(result: Row, row: Row, destination: string, ...aliases: string[]): void {
    const supplied = field(row, ...aliases);
    const person = object(supplied);
    if (person) result[destination] = selectFields(person, personFields);
    if (supplied === null) result[destination] = null;
}

function attachPost(result: Row, row: Row, destination: string, ...aliases: string[]): void {
    const supplied = field(row, ...aliases);
    const post = object(supplied);
    if (post) {
        const selected = selectFields(post, activityPostFields);
        attachPerson(selected, post, 'author', 'author');
        result[destination] = selected;
    }
    if (supplied === null) result[destination] = null;
}

function recentProfileRows(input: Row, source: SourceData, kind: 'reactions' | 'comments'): Row[] {
    const isReaction = kind === 'reactions';
    const requested = targets(input['usernames'], 'usernames', isReaction ? 1_000 : 100, profileKey);
    const limit = integerInput(input['limit'], 'limit', 100, 3_000);
    const groups = groupTargets(records(source, kind), requested,
        (row) => ownerReferences(row, isReaction ? 'reactor' : 'author'), profileKey);
    return requested.map(({ id, submitted }) => {
        const selection = deduplicate(groups.get(id) ?? [], isReaction ? reactionKey : commentId).sort(newest);
        return {
            profile_input: submitted,
            [kind]: selection.slice(0, limit).map(isReaction ? profileReactionRow : profileCommentRow),
        };
    });
}

function profileReactionRow(row: Row): Row {
    const result = selectFields(row, {
        action: ['reaction_type', 'reactionType'], text: ['post_content'],
        post_stats: ['stats', 'engagement_stats'], timestamps: ['posted_at', 'postedAt'],
    });
    const post = object(field(row, 'post'));
    if (post) attachPerson(result, post, 'author', 'author');
    else attachPerson(result, row, 'author', 'post_author', 'author');
    attachPost(result, row, 'post', 'post');
    return result;
}

function profileCommentRow(row: Row): Row {
    const result = selectFields(row, { ...commentFields, url: ['comment_url', 'commentUrl'] });
    attachPerson(result, row, 'author', 'author');
    attachPost(result, row, 'post', 'post');
    const id = commentId(row);
    if (id) result['comment_id'] = id;
    return result;
}

export const profileReactions: Handler = (input, source) => recentProfileRows(input, source, 'reactions');

export const profileComments: Handler = (input, source) => recentProfileRows(input, source, 'comments');

export const postReactions: Handler = (input, source) => {
    const requested = targets(input['post_urls'], 'post_urls', 1_000, postIdentifier);
    const limit = integerInput(input['limit'], 'limit', 100, 100);
    const number = integerInput(input['page_number'], 'page_number', 1);
    const type = option(input['reaction_type'], 'reaction_type', reactionTypes) ?? 'ALL';
    const groups = groupTargets(records(source, 'reactions'), requested, postReferences, postIdentifier);

    return requested.flatMap(({ id, submitted }) => {
        const matching = (groups.get(id) ?? []).filter((row) => type === 'ALL' ||
            normalizedType(field(row, 'reaction_type', 'reactionType', 'action')) === type);
        return page(deduplicate(matching, reactionKey).sort(newest), number, limit).map((row) => {
            const supplied = field(row, 'reaction_type', 'reactionType', 'action');
            const normalized = normalizedType(supplied);
            const metadata: Row = { post_input: submitted, page_number: number, reaction_type: type };
            const post = object(row['post']);
            const suppliedUrl = [field(row, 'post_url', 'postUrl'), post && field(post, 'url', 'post_url', 'postUrl'), submitted]
                .map(text).find((value): value is string => value !== undefined && linkedInUrl(value) !== undefined && postIdentifier(value) === id);
            if (suppliedUrl) metadata['post_url'] = suppliedUrl;
            const result: Row = { _metadata: metadata };
            if (normalized !== undefined || supplied === null) result['reaction_type'] = normalized ?? null;
            attachPerson(result, row, 'reactor', 'reactor');
            return result;
        });
    });
};

interface CommentNode {
    row: Row;
    id?: string;
    parent?: string;
}

function collectCommentNodes(rows: readonly Row[], postId: string): CommentNode[] {
    const byId = new Map<string, CommentNode>();
    const expanded = new Set<Row>();
    const nodes: CommentNode[] = [];
    const pending: CommentNode[] = rows.map((row) => ({ row })).reverse();
    while (pending.length) {
        const item = pending.pop();
        if (!item) break;
        const id = commentId(item.row);
        const suppliedParent = eventId(field(item.row, 'parent_comment_id', 'parentCommentId'));
        if (item.parent && suppliedParent && item.parent !== suppliedParent) {
            throw new ActorError('INVALID_SOURCE_DATA', 'Nested comment has conflicting parent IDs');
        }
        const parent = suppliedParent ?? item.parent;
        const previous = id ? byId.get(id) : undefined;
        if (previous && previous.parent && parent && previous.parent !== parent) {
            throw new ActorError('INVALID_SOURCE_DATA', 'Duplicate comment has conflicting parent IDs');
        }
        if (previous) {
            if (!previous.parent && parent) previous.parent = parent;
        } else {
            const current: CommentNode = { row: item.row, ...(id ? { id } : {}), ...(parent ? { parent } : {}) };
            if (id) byId.set(id, current);
            nodes.push(current);
        }

        const replies = field(item.row, 'replies');
        if (!Array.isArray(replies) || replies.length === 0 || expanded.has(item.row)) continue;
        if (!id) throw new ActorError('INVALID_SOURCE_DATA', 'A comment with nested replies requires an ID');
        expanded.add(item.row);
        for (let index = replies.length - 1; index >= 0; index -= 1) {
            const replyRow = object(replies[index]);
            if (!replyRow) throw new ActorError('INVALID_SOURCE_DATA', 'A nested reply must be an object');
            const relatedIds = postReferences(replyRow).map(postIdentifier).filter((id) => id !== undefined);
            if (relatedIds.length && !relatedIds.includes(postId)) {
                throw new ActorError('INVALID_SOURCE_DATA', 'A nested reply references a different post');
            }
            pending.push({ row: replyRow, parent: id });
        }
    }
    return nodes;
}

function relevance(row: Row): number | undefined {
    const explicit = field(row, 'relevance_score', 'relevanceScore');
    if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit;
    const stats = object(field(row, 'stats', 'comment_stats'));
    const reactions = stats && field(stats, 'total_reactions', 'totalReactionCount');
    return typeof reactions === 'number' && Number.isFinite(reactions) && reactions >= 0 ? reactions : undefined;
}

function arrangeThread(nodes: CommentNode[], sortedByRelevance: boolean): CommentNode[] {
    nodes.sort((left, right) => {
        const score = sortedByRelevance ? descending(relevance(left.row), relevance(right.row)) : 0;
        return score || newest(left.row, right.row);
    });
    const ids = new Set(nodes.map(({ id }) => id));
    const branches = new Map<string, CommentNode[]>();
    const roots = [];
    for (const node of nodes) {
        if (!node.parent || !ids.has(node.parent)) {
            roots.push(node);
            continue;
        }
        const children = branches.get(node.parent) ?? [];
        children.push(node);
        branches.set(node.parent, children);
    }

    const ordered = [];
    const pending = roots.reverse();
    while (pending.length) {
        const node = pending.pop();
        if (!node) break;
        ordered.push(node);
        const children = node.id ? branches.get(node.id) : undefined;
        if (children) {
            for (const child of children.reverse()) pending.push(child);
        }
    }
    if (ordered.length !== nodes.length) throw new ActorError('INVALID_SOURCE_DATA', 'Comment parent IDs create a cycle');
    return ordered;
}

export const postEngagements: Handler = (input, source) => {
    const requested = targets(input['postIds'], 'postIds', 500, postIdentifier);
    const limit = integerInput(input['limit'], 'limit', 100, 100);
    const number = integerInput(input['page_number'], 'page_number', 1);
    const sortedByRelevance = option(input['sortOrder'], 'sortOrder', ['most recent', 'most relevant'] as const) === 'most relevant';
    const groups = groupTargets(records(source, 'comments'), requested, postReferences, postIdentifier);

    return requested.flatMap(({ id, submitted }) => {
        const thread = arrangeThread(collectCommentNodes(groups.get(id) ?? [], id), sortedByRelevance);
        return page(thread, number, limit).map(({ row, id: itemId, parent }) => {
            const result = selectFields(row, commentFields);
            if (itemId) result['comment_id'] = itemId;
            if (parent) result['parent_comment_id'] = parent;
            result['comment_type'] = parent || field(row, 'comment_type') === 'reply' ? 'reply' : 'comment';
            result['post_input'] = submitted;
            attachPerson(result, row, 'author', 'author');
            return result;
        });
    });
};

export const postReshares: Handler = (input, source) => {
    const requested = targets(input['post_urls'], 'post_urls', 1_000, postIdentifier);
    const limit = integerInput(input['limit'], 'limit', 100, 100);
    const number = integerInput(input['page_number'], 'page_number', 1);
    const groups = groupTargets(records(source, 'reshares'), requested, (row) => postReferences(row, true), postIdentifier);

    return requested.flatMap(({ id, submitted }) => {
        const reposts = deduplicate(groups.get(id) ?? [], (row) => eventId(field(row, 'reshare_id', 'repost_id', 'id', 'urn'))).sort(newest);
        return page(reposts, number, limit).map((row) => {
            const result = selectFields(row, {
                reshare_id: ['repost_id', 'id'], reshare_url: ['repost_url', 'url'],
                text: ['content'], posted_at: ['postedAt', 'timestamps'],
                stats: ['engagement_stats'], media: ['attachments'],
            });
            result['post_input'] = submitted;
            attachPerson(result, row, 'reposter', 'reposter', 'author');
            attachPost(result, row, 'original_post', 'original_post', 'post');
            return result;
        });
    });
};
