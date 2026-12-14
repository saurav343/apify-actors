import type { Row } from '../src/index.ts';

export const profile = 'fixture-contract-member';
export const postId = '8900000000000000011';
const originalId = '8900000000000000012';
export const postUrl = `https://www.linkedin.com/feed/update/urn:li:activity:${postId}/`;
const originalUrl = `https://www.linkedin.com/feed/update/urn:li:activity:${originalId}/`;
const mediaUrl = 'https://media.example.test/demo';
export const postedAt = { date: '2026-04-07T12:00:00Z', relative: '2 days ago', timestamp: 1_775_563_200_000 };
export const author = {
  first_name: 'Fixture', last_name: 'Member', name: 'Fixture Member', username: profile,
  headline: 'Café 東京', profile_url: `https://www.linkedin.com/in/${profile}/`, profile_picture: `${mediaUrl}/avatar.png`,
};
const flatStats = { total_reactions: 9, like: 3, support: 1, love: 2, insight: 0, celebrate: 3, comments: 0, reposts: 2 };
const batchStats = { total_reactions: 9, likes: 3, appreciations: 2, empathy: 0, interests: 1, praises: 3, comments: 0, reposts: 2 };
const detailedStats = { total_reactions: 9, comments: 0, shares: 2,
  reactions: { appreciation: 2, empathy: 0, entertainment: 0, interest: 1, like: 3, praise: 3 } };
const media = { type: 'video', thumbnail: `${mediaUrl}/preview.png`, url: `${mediaUrl}/video.mp4`, duration: 17 };
export const article = { title: 'Fixture article', subtitle: 'Editorial', thumbnail: media.thumbnail, url: `${mediaUrl}/article` };
export const document = { title: 'Fixture PDF', thumbnail: media.thumbnail, url: `${mediaUrl}/test.pdf`, page_count: 4 };
export const richPost = {
  id: postId, urn: postId, full_urn: `urn:li:activity:${postId}`, url: postUrl, posted_at: postedAt, post_type: 'reshare',
  text: 'Contract fixture', author, stats: flatStats, article, document,
  media: { ...media, images: [{ width: 640, height: 480, url: media.thumbnail }] },
  reshared_post: { urn: originalId, url: originalUrl, posted_at: postedAt, post_type: 'video',
    text: 'Source of the reshare', author, media, stats: flatStats },
};
export const detailRow = { post: { id: postId, url: postUrl, text: richPost.text, type: richPost.post_type, created_at: postedAt },
  author, media: [media], stats: detailedStats, article, document, reshared_post: richPost.reshared_post };
const comment = { comment_id: '933', text: 'Fixture comment', author, url: `${postUrl}?commentId=933`, post_id: postId, media };
const detailComment = { ...comment, posted_at: postedAt, is_edited: false, is_pinned: true,
  stats: { total_reactions: 9, comments: 0, reactions: detailedStats.reactions },
  replies: [{ comment_id: '934', text: 'Reply fixture', posted_at: postedAt }] };

export const deepContractInputs: Readonly<Record<number, Row>> = {
  9: { username: profile, limit: 1, sourceData: { posts: [richPost,
    { id: '8900000000000000013', author, posted_at: '2026-04-06T12:00:00Z', text: 'A previous post by the same author' }] } },
  13: { post_urls: [postId, postUrl], sourceData: { posts: [{ ...richPost, stats: detailedStats, media: [media] }] } },
  10: { usernames: [profile], sourceData: { posts: [{ ...richPost, posted_at: postedAt.date, stats: batchStats }] } },
  18: { usernames: [profile], sourceData: { comments: [{ ...comment, posted_at: postedAt.date, stats: batchStats }] } },
  19: { postIds: [postId], sourceData: { comments: [detailComment] } },
  2: { identifier: ['fixture-lab'], sourceData: { companies: [{ basic_info: { public_identifier: 'fixture-lab',
    name: 'Fixture Lab', description: 'Testing café', industries: ['Research'], specialties: ['Contract testing'],
    website: 'https://fixture.example.test/' }, locations: { headquarters: { city: 'Tokyo', country: 'Japan', state: 'Tokyo' } },
    stats: { employee_count: 0, follower_count: 19 } }] } },
  5: { usernames: [profile], sourceData: { profiles: [{ basic_info: { public_identifier: profile,
    location: { city: 'Tokyo', country: 'Japan', full: 'Tokyo, Japan' } }, experience: [{ title: 'Analyst', company: 'Fixture Lab',
    duration: '2 years' }], education: [{ degree: 'BSc', school: 'Fixture Institute' }] }] } },
  17: { post_urls: [postId], reaction_type: 'LIKE', sourceData: { reactions: [{ post_url: postUrl,
    reaction_type: 'LIKE', reactor: { ...author, urn: 'urn:li:member:29', profile_pictures: {
      large: `${mediaUrl}/large.png`, medium: `${mediaUrl}/medium.png`, original: author.profile_picture,
      small: `${mediaUrl}/small.png`,
    } } }] } },
};

export const batchCursorInput: Row = { usernames: [profile], limit: 1, sourceData: deepContractInputs[9]!['sourceData'] };
