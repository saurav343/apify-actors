import type { SourceData } from '@linkedin-actors/core';
import { describe, expect, it } from 'vitest';
import {
    companyPosts,
    companyPostsBatch,
    massProfilePosts,
    postDetail,
    postIdentifier,
    postsSearch,
    profilePosts,
} from '../src/posts.js';

const firstId = '9000000000000000001';
const secondId = '9000000000000000002';
const thirdId = '9000000000000000003';
const fourthId = '9000000000000000004';
const firstUrl = `https://www.linkedin.com/posts/example_release_activity-${firstId}-abc`;

function source(): SourceData {
    const now = Date.now();
    return { posts: [
        {
            id: firstId,
            url: firstUrl,
            posted_at: { timestamp: now - 1_000 },
            author: { username: 'example', member_urn: 'urn:li:person:CaseSensitive', job_title: 'QA Engineer', company_id: '250', industry_id: '4' },
            company_id: '11',
            company_slug: 'example-studio',
            text: 'Now hiring a QA engineer',
            media: { type: 'image', url: 'https://example.test/photo.png' },
            stats: { total_reactions: 1, comments: 0, reposts: null },
        },
        { id: secondId, posted_at: { timestamp: now - 2_000 }, author: { profile_url: 'https://www.linkedin.com/in/example/' },
            text: 'Release notes', company_id: '11', company_slug: 'example-studio', stats: { total_reactions: 5 } },
        { id: thirdId, posted_at: { timestamp: now - 3_000 }, author: { username: 'other' }, text: 'Growth update',
            company_id: '12', company_slug: 'second-studio' },
        { id: fourthId, posted_at: { timestamp: now - 31 * 86_400_000 }, author: { username: 'example',
            member_urn: 'urn:li:person:CaseSensitive', job_title: 'QA Engineer', company_id: '250', industry_id: '4' },
        text: 'Hiring a QA Engineer', company_id: '11', company_slug: 'example-studio' },
        { urn: `urn:li:activity:${firstId}`, url: firstUrl, text: 'Duplicate input row' },
    ] };
}

describe('authorized-source post Actors', () => {
    it('batches company posts by exact company, preserves order, and de-duplicates aliases', () => {
        const result = companyPostsBatch({ company_names: ['second-studio, example-studio',
            'https://www.linkedin.com/company/example-studio/'], limit: 1 }, source());
        expect(result).toMatchObject([
            { company_name: 'second-studio', posts: [{ urn: thirdId }] },
            { company_name: 'example-studio', posts: [{ urn: firstId }] },
        ]);
        expect(companyPostsBatch({ company_names: ['studio'] }, source())).toEqual([{ company_name: 'studio', posts: [] }]);
    });

    it('requires the prior scoped profile page token and supports automatic totals', () => {
        const data = source();
        const input = { username: 'https://www.linkedin.com/in/example/', limit: 1 };
        const first = profilePosts(input, data)[0]?.['data'];
        expect(first).toMatchObject({ posts: [{ urn: firstId }] });
        if (typeof first !== 'object' || first === null || !('pagination_token' in first)) throw new Error('Missing token');
        const continuation = { page_number: 2, pagination_token: first.pagination_token };
        expect(profilePosts({ ...input, ...continuation }, data)).toMatchObject([{ data: { posts: [{ urn: secondId }] } }]);
        expect(() => profilePosts({ ...input, ...continuation, username: 'other' }, data)).toThrow(/previous page/);
        expect(() => profilePosts({ ...input, ...continuation, limit: 2 }, data)).toThrow(/previous page/);
        expect(profilePosts({ ...input, page_number: 2, total_posts: 2 }, data))
            .toMatchObject([{ data: { posts: [{ urn: firstId }, { urn: secondId }], pagination_token: null } }]);
    });

    it('applies batch profile limits independently and uses total_posts when supplied', () => {
        const input = { usernames: ['other, https://www.linkedin.com/in/example', 'example', 'absent'], limit: 1 };
        const result = massProfilePosts({ ...input, total_posts: 2 }, source());
        expect(result).toMatchObject([
            { username: 'other', posts: [{ urn: thirdId }] },
            { username: 'example', posts: [{ urn: firstId }, { urn: secondId }] },
            { username: 'absent', posts: [] },
        ]);
    });

    it('combines every documented post-search filter and keeps opaque member URNs case-sensitive', () => {
        const input = {
            keyword: '"qa engineer" OR growth', company_urns: 'urn:li:organization:11', date_filter: 'past-week',
            author_company_urns: '250,251', author_industry_urns: '4', member_urns: 'CaseSensitive',
            author_job_title: 'qa engineer', sort_type: 'date_posted',
        };
        expect(postsSearch(input, source())).toMatchObject([{ urn: firstId }]);
        expect(postsSearch({ ...input, member_urns: 'casesensitive' }, source())).toEqual([]);
        expect(postsSearch({ keyword: '"release note"' }, source())).toEqual([]);
        expect(postsSearch({ keyword: 'hiring OR growth', sort_type: 'date_posted', limit: 1, page_number: 2 }, source()))
            .toMatchObject([{ urn: thirdId }]);
    });

    it('paginates company posts and sorts top posts by observed reaction counts', () => {
        const input = { company_name: 'https://linkedin.com/company/example-studio/', limit: 1 };
        expect(companyPosts({ ...input, sort: 'top' }, source())).toMatchObject([{ urn: secondId }]);
        expect(companyPosts({ ...input, page_number: 2 }, source())).toMatchObject([{ urn: secondId }]);
    });

    it('matches only supported post URLs, deduplicates IDs and preserves null and zero', () => {
        expect(postIdentifier(firstUrl)).toBe(firstId);
        expect(postIdentifier(`https://linkedin.com/feed/update/urn%3Ali%3Aactivity%3A${firstId}/`)).toBe(firstId);
        expect(postIdentifier(`https://linkedin.com.example.test/posts/x_activity-${firstId}`)).toBeUndefined();
        expect(postIdentifier(`https://linkedin.com/in/example?post=${firstId}`)).toBeUndefined();
        expect(postIdentifier(Number(firstId))).toBeUndefined();
        expect(postDetail({ post_urls: [firstUrl, firstId, '9000000000000000010'] }, source())).toEqual([{
            post: { id: firstId, url: firstUrl, text: 'Now hiring a QA engineer', created_at: expect.objectContaining({ timestamp: expect.any(Number) }) },
            author: expect.objectContaining({ username: 'example' }),
            media: [{ type: 'image', url: 'https://example.test/photo.png' }],
            stats: { total_reactions: 1, comments: 0, reposts: null, shares: null },
        }]);
    });

    it('distinguishes unavailable collections and malformed inputs from empty authorized records', () => {
        expect(() => companyPosts({ company_name: 'studio' }, {})).toThrow();
        expect(companyPosts({ company_name: 'studio' }, { posts: [] })).toEqual([]);
        expect(() => companyPosts({ company_name: 'https://example.test/company/studio/' }, { posts: [] })).toThrow(/company_name/);
        expect(() => postDetail({ post_urls: [firstId] }, { posts: [{}] })).toThrow(/source post/);
        expect(() => postsSearch({ keyword: 'growth OR' }, { posts: [] })).toThrow(/search terms/);
    });
});
