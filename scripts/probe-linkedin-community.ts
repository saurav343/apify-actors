import { parseArgs } from 'node:util';
import { LinkedInCommunityError, probeLinkedInCommunity } from '../packages/backend/src/linkedin-community.ts';

try {
  const { values } = parseArgs({ options: {
    organization: { type: 'string' }, page: { type: 'string' }, version: { type: 'string' }, post: { type: 'string' },
    'sample-detail': { type: 'boolean' }, engagement: { type: 'boolean' },
  }, allowPositionals: false, strict: true });
  if (!values.organization && !values.page) {
    throw new LinkedInCommunityError('ORGANIZATION_REQUIRED', 'Pass --page with a company Page URL or --organization with the approved Page’s organization ID or URN.');
  }
  const started = performance.now();
  const result = await probeLinkedInCommunity({
    accessToken: process.env['ACTOR_LINKEDIN_CM_ACCESS_TOKEN'] ?? '',
    ...(values.organization ? { organization: values.organization } : {}),
    ...(values.page ? { page: values.page } : {}), ...(values.version ? { version: values.version } : {}),
    ...(values.post ? { post: values.post } : {}), sampleDetail: values['sample-detail'] === true, engagement: values.engagement === true,
  });
  console.log(JSON.stringify({ ...result, durationMs: Math.round(performance.now() - started) }, null, 2));
} catch (error) {
  if (error instanceof LinkedInCommunityError) {
    console.error(JSON.stringify({ code: error.code, message: error.message, upstreamStatus: error.status, retryAfterSeconds: error.retryAfter }));
  } else {
    console.error('Probe failed. Check the documented options and local token environment.');
  }
  process.exitCode = 1;
}
