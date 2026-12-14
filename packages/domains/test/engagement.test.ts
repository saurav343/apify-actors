import { describe, expect, it } from 'vitest';
import { postEngagements, postReactions, postReshares, profileComments, profileReactions } from '../src/engagement.ts';

const postId = '8700000000000000001';
const otherPostId = '8700000000000000002';
const postUrl = `https://www.linkedin.com/posts/sample-author_example-activity-${postId}-a1/`;
const aliceUrl = 'https://www.linkedin.com/in/sample-alice/';
const bobUrl = 'https://www.linkedin.com/in/sample-bob/';

const reactions = [
    { id: 'a', post_id: postId, reactor: { profile_url: aliceUrl, name: 'Fixture Alice' }, reaction_type: 'like', posted_at: '2026-12-10' },
    { id: 'b', post_id: postId, reactor: { profile_url: bobUrl, name: 'Fixture Bob' }, reaction_type: 'LIKE', posted_at: '2026-12-09' },
    { id: 'c', post_id: postId, reactor: { profile_url: 'https://www.linkedin.com/in/sample-carol/' }, reaction_type: 'INTEREST', posted_at: '2026-12-08' },
    { id: 'd', post_id: otherPostId, reactor: { profile_url: aliceUrl }, reaction_type: 'PRAISE', posted_at: '2026-12-07' },
];

it('Actor 17 matches LinkedIn display reaction names against the API filter', () => {
    const source = { reactions: [{ post_id: postId, reaction_type: 'Celebrate', reactor: { profile_url: aliceUrl } },
        { post_id: postId, reaction_type: 'Support', reactor: { profile_url: bobUrl } }] };
    expect(postReactions({ post_urls: [postUrl], reaction_type: 'PRAISE' }, source)).toMatchObject([{ reaction_type: 'PRAISE' }]);
    expect(postReactions({ post_urls: [postUrl], reaction_type: 'APPRECIATION' }, source)).toMatchObject([{ reaction_type: 'APPRECIATION' }]);
});

describe('Actors 16–18 authorized engagement', () => {
    it('limits each reacting profile after normalization and exact match', () => {
        expect(profileReactions({ usernames: [`sample-alice, ${bobUrl}`, aliceUrl], limit: 1 }, { reactions })).toEqual([
            { profile_input: 'sample-alice', reactions: [{ action: 'like', timestamps: '2026-12-10' }] },
            { profile_input: bobUrl, reactions: [{ action: 'LIKE', timestamps: '2026-12-09' }] },
        ]);
    });

    it('filters post reactions before applying batch pagination and de-duplicates equivalent targets', () => {
        const result = postReactions({ post_urls: [postUrl, postId, otherPostId], reaction_type: 'LIKE', page_number: 2, limit: 1 }, { reactions });
        expect(result).toEqual([{
            reaction_type: 'LIKE', reactor: { name: 'Fixture Bob', profile_url: bobUrl },
            _metadata: { post_input: postUrl, post_url: postUrl, reaction_type: 'LIKE', page_number: 2 },
        }]);
    });

    it('uses the comment author for profile filtering with explicit missing fields', () => {
        const source = { comments: [
            { comment_id: '16', text: 'Old sample', post_id: otherPostId, author: { profile_url: aliceUrl }, posted_at: '2026-12-01' },
            { comment_id: '17', text: 'New sample', post: { id: postId, text: 'Authorized sample' },
                author: { profile_url: aliceUrl, headline: null }, posted_at: '2026-12-09' },
            { comment_id: '18', text: 'Another author', author: { profile_url: bobUrl }, posted_at: '2026-12-10' },
        ] };
        expect(profileComments({ usernames: ['sample-alice'], limit: 1 }, source)).toEqual([{
            profile_input: 'sample-alice', comments: [{ comment_id: '17', text: 'New sample', posted_at: '2026-12-09',
                author: { profile_url: aliceUrl, headline: null }, post: { id: postId, text: 'Authorized sample' } }],
        }]);
        expect(() => profileComments({ usernames: [aliceUrl], limit: 0 }, source)).toThrow(/limit/);
        expect(() => profileReactions({ usernames: [aliceUrl] }, {})).toThrow(/no reactions collection/);
    });
});

describe('Actors 19–20 authorized post activity', () => {
    it('orders threads by the selected ranking, returns nested replies and fills parent IDs only when known', () => {
        const comments = [
            { post_id: postId, comment_id: '1', posted_at: '2026-12-10', stats: { total_reactions: 1 } },
            { post_id: postId, comment_id: '2', posted_at: '2026-12-09', stats: { total_reactions: 4 },
                replies: [{ comment_id: '3', text: 'Acknowledged', is_pinned: false }] },
            { post_id: postId, comment_id: '3', text: 'Acknowledged', parent_comment_id: '2', is_pinned: false },
            { post_id: otherPostId, comment_id: '4', posted_at: '2026-12-11' },
        ];
        expect(postEngagements({ postIds: [postUrl], sortOrder: 'most relevant', limit: 2 }, { comments })).toMatchObject([
            { comment_id: '2', comment_type: 'comment', post_input: postUrl },
            { comment_id: '3', comment_type: 'reply', parent_comment_id: '2', is_pinned: false },
        ]);
        expect(postEngagements({ postIds: [postId], sortOrder: 'most recent', limit: 1 }, { comments })).toMatchObject([
            { comment_id: '1' },
        ]);
        expect(postEngagements({ postIds: [postId], sortOrder: 'most relevant', page_number: 2, limit: 2 }, { comments })).toMatchObject([
            { comment_id: '1' },
        ]);
    });

    it('rejects cyclic thread links and replies claiming another post', () => {
        expect(() => postEngagements({ postIds: [postId] }, { comments: [
            { post_id: postId, comment_id: '1', parent_comment_id: '2' },
            { post_id: postId, comment_id: '2', parent_comment_id: '1' },
        ] })).toThrow(/cycle/);
        expect(() => postEngagements({ postIds: [postId] }, { comments: [
            { post_id: postId, comment_id: '1', replies: [{ post_id: otherPostId, comment_id: '2' }] },
        ] })).toThrow(/different post/);
    });

    it('matches the original post, retains reposter and optional stats, and suppresses unrelated results', () => {
        const reshares = [
            { id: '1', post_id: otherPostId, original_post_id: postId,
                original_post: { id: postId, text: 'Sample original' }, repost_url: 'https://www.linkedin.com/feed/update/urn:li:activity:9001/',
                reposter: { profile_url: aliceUrl }, engagement_stats: { total_reactions: 0 } },
        ];
        expect(postReshares({ post_urls: [otherPostId] }, { reshares })).toEqual([]);
        expect(postReshares({ post_urls: [postUrl, postId] }, { reshares })).toEqual([{
            reshare_id: '1', reshare_url: 'https://www.linkedin.com/feed/update/urn:li:activity:9001/',
            stats: { total_reactions: 0 }, post_input: postUrl,
            reposter: { profile_url: aliceUrl }, original_post: { id: postId, text: 'Sample original' },
        }]);
        expect(postReshares({ post_urls: [postId], page_number: 2, limit: 1 }, { reshares })).toEqual([]);
    });
});
