import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, test, vi } from 'vitest';
import { portfolioProfiles } from '../src/portfolio-profile.ts';
import { createServer } from '../src/server.ts';

const profile = 'https://www.linkedin.com/in/controlled-example/';
const portfolio = 'https://controlledexample.github.io/profile/';

test('Actor 01 displays a reciprocally verified portfolio and keeps it out of exports', async () => {
  const upstream = vi.fn<typeof fetch>().mockImplementation(async input => {
    const url = String(input);
    if (url.endsWith('/social_accounts')) return Response.json([{ provider: 'linkedin', url: profile }]);
    if (url === 'https://api.github.com/users/controlledexample') return Response.json({ login: 'ControlledExample', blog: portfolio });
    expect(url).toBe(portfolio);
    return new Response(`<script type="application/ld+json">${JSON.stringify({
      '@type': 'Person', name: 'Controlled Person', jobTitle: 'Engineer', sameAs: [profile],
      address: { addressLocality: 'Test City', streetAddress: 'Omit this' },
      alumniOf: [{ '@type': 'CollegeOrUniversity', name: 'Test University' }, { '@type': 'Organization', name: 'Former Employer' }], email: 'omit@example.test',
    })}</script>`, { headers: { 'Content-Type': 'text/html' } });
  });
  const server = createServer({ portfolioProfileUrls: [profile], portfolioFetch: upstream }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const run = (username: string, format = 'json') => fetch(`${base}/api/actors/01-profile-detail/run?format=${format}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username }),
  });
  try {
    const denied = await run(profile, 'csv');
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({ error: { code: 'PORTFOLIO_EXPORT_NOT_PERMITTED' } });
    const unrelated = await run('unapproved-example');
    expect(unrelated.status).toBe(422);
    expect(upstream).not.toHaveBeenCalled();
    const result = await run('controlled-example');
    expect(result.status).toBe(200);
    const output = await result.json();
    expect(output).toMatchObject({ source: 'owner_portfolio_profile', displayOnly: true, rowCount: 1, rows: [{
      basic_info: { fullname: 'Controlled Person', profile_url: profile, headline: 'Engineer', location: { city: 'Test City' } },
      education: [{ school: 'Test University' }], source_provenance: { origin: 'owner_published_portfolio', publisher_url: portfolio },
    }] });
    expect(JSON.stringify(output)).not.toContain('Omit this');
    expect(JSON.stringify(output)).not.toContain('Former Employer');
    expect(JSON.stringify(output)).not.toContain('omit@example.test');
    expect(upstream).toHaveBeenCalledTimes(3);
  } finally { await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done())); }
});

test('portfolio acquisition rejects non-publisher URLs and requires both exact identity bindings', async () => {
  let blog = 'https://unverified.example/';
  const upstream = vi.fn<typeof fetch>().mockImplementation(async input => {
    const url = String(input);
    if (url.endsWith('/social_accounts')) return Response.json([{ provider: 'linkedin', url: profile }]);
    if (url.startsWith('https://api.github.com/')) return Response.json({ login: 'controlledexample', blog });
    expect(url).toBe(portfolio);
    return new Response('<script type="application/ld+json">{"@type":"Person","name":"Different Person"}</script>',
      { headers: { 'Content-Type': 'text/html' } });
  });
  const source = portfolioProfiles([profile], upstream);
  await expect(source.acquire({ username: profile })).rejects.toMatchObject({ code: 'PORTFOLIO_IDENTITY_UNCONFIRMED' });
  expect(upstream).toHaveBeenCalledTimes(2);
  blog = portfolio;
  await expect(source.acquire({ username: profile })).rejects.toMatchObject({ code: 'PORTFOLIO_IDENTITY_UNCONFIRMED' });
  expect(upstream).toHaveBeenCalledTimes(5);
});

test('owner profile batches deduplicate selectors and retain the source and lookup outcome for each profile', async () => {
  const second = 'https://www.linkedin.com/in/second-example/';
  const upstream = vi.fn<typeof fetch>().mockImplementation(async input => {
    const url = String(input);
    if (url === 'https://api.github.com/users/controlledexample/social_accounts') return Response.json([{ provider: 'linkedin', url: profile }]);
    if (url === 'https://api.github.com/users/controlledexample') return Response.json({ login: 'controlledexample', blog: portfolio });
    if (url === portfolio) return new Response('<script type="application/ld+json">' + JSON.stringify({
      '@type': 'Person', sameAs: profile, name: 'Portfolio Owner',
    }) + '</script>', { headers: { 'Content-Type': 'text/html' } });
    if (url === 'https://api.github.com/users/secondexample/social_accounts') return Response.json([{ provider: 'linkedin', url: second }]);
    expect(url).toBe('https://api.github.com/users/secondexample');
    return Response.json({ login: 'secondexample', type: 'User', name: 'Account Owner',
      blog: 'https://other.example/', location: 'Public City', email: 'omit@example.test' });
  });
  const server = createServer({ portfolioProfileUrls: [profile, second], portfolioFetch: upstream }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const run = (actor: string, format = 'json') => fetch(`${base}/api/actors/${actor}/run?format=${format}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: [profile, second, 'SECOND-EXAMPLE', 'unapproved-example'] }),
  });
  try {
    const denied = await run('05-profile-batch', 'csv');
    expect(denied.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
    const batch = await run('05-profile-batch');
    expect(batch.status).toBe(200);
    expect(await batch.json()).toMatchObject({ displayOnly: true, rows: [{
      results: { 'controlled-example': { basic_info: { fullname: 'Portfolio Owner' } },
        'second-example': { basic_info: { fullname: 'Account Owner', location: { full: 'Public City' } } } },
      totalProcessed: 2, failedUsernames: ['unapproved-example'], totalFailed: 1,
      source_provenance: { records: {
        'controlled-example': { origin: 'owner_published_portfolio' },
        'second-example': { origin: 'owner_published_github_profile', publisher_url: 'https://github.com/secondexample' },
      }, unresolved: { 'unapproved-example': 'PORTFOLIO_OUT_OF_SCOPE' } },
    }] });
    expect(upstream).toHaveBeenCalledTimes(5);
    const sections = await run('06-profile-full-sections');
    expect(sections.status).toBe(200);
    const output = await sections.json();
    expect(output).toMatchObject({ displayOnly: true, rows: [
      { basic_info: { fullname: 'Portfolio Owner' }, source_provenance: { origin: 'owner_published_portfolio' } },
      { basic_info: { fullname: 'Account Owner' }, source_provenance: { origin: 'owner_published_github_profile' } },
      { requested_identifier: 'unapproved-example', error: { code: 'RECORD_NOT_FOUND' },
        source_provenance: { origin: 'not_acquired' } },
    ] });
    expect(JSON.stringify(output)).not.toContain('omit@example.test');
    expect(upstream).toHaveBeenCalledTimes(10);
  } finally { await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done())); }
});
