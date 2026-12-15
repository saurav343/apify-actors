import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { createServer } from './server.ts';

const host = process.env['ACTOR_HOST'] ?? '127.0.0.1';
const port = Number(process.env['ACTOR_PORT'] ?? '8787');
if (!isIP(host) || !Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('Configure ACTOR_HOST as a specific IP address and ACTOR_PORT as a valid TCP port.');
}
if (['0.0.0.0', '::'].includes(host)) {
  throw new Error('Use a specific local or private interface address for the unauthenticated backend.');
}

const page = process.env['ACTOR_LINKEDIN_CM_PAGE'];
const accessToken = process.env['ACTOR_LINKEDIN_CM_ACCESS_TOKEN'];
const publisherConfigPath = process.env['ACTOR_PUBLISHER_FEEDS_FILE'];
const wikidataContact = process.env['ACTOR_WIKIDATA_CONTACT'];
const portfolioProfileUrls = process.env['ACTOR_PORTFOLIO_PROFILE_URLS']
  ?.split(',').map(value => value.trim()).filter(Boolean);
let publisherConfig: unknown;
if (publisherConfigPath) {
  try {
    publisherConfig = JSON.parse(await readFile(publisherConfigPath, 'utf8')) as unknown;
  } catch {
    throw new Error('Cannot read the publisher configuration. Set ACTOR_PUBLISHER_FEEDS_FILE to a valid UTF-8 JSON config.');
  }
}
const server = createServer({ host, experimentalNycJobs: process.env['ACTOR_EXPERIMENTAL_NYC_JOBS'] === '1',
  ...(publisherConfig === undefined ? {} : { publisherFeeds: publisherConfig }),
  ...(wikidataContact ? { wikidataContact } : {}),
  ...(portfolioProfileUrls?.length ? { portfolioProfileUrls } : {}),
  ...(page || accessToken ? { linkedinCommunity: { ...(page ? { page } : {}), ...(accessToken ? { accessToken } : {}) } } : {}),
});
server.listen(port, host, () => {
  process.stdout.write(`Actor backend listening on http://${host.includes(':') ? `[${host}]` : host}:${port}\n`);
});
