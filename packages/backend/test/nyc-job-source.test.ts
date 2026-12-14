import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';

const request = { sourceProvider: 'nyc_open_data', job_id: ['812345', '812346'] };

test('the default LinkedIn product neither advertises nor executes the NYC experiment', async () => {
  const upstream = vi.fn(async () => Response.json([]));
  await withServer(upstream, async url => {
    const catalog = await (await fetch(`${url}/api/actors/15-job-detail`)).json();
    expect.soft(catalog.sourceModes).toEqual(['authorized_json']);
    expect.soft(catalog.inputSchema.properties).not.toHaveProperty('sourceProvider');
    const response = await submit(url, request);
    expect.soft(response.status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  }, false);
});

test('Actor 15 acquires only selected external jobs and includes provenance in the Actor output', async () => {
  const upstream = vi.fn(async () => Response.json([{ job_id: '812345', posting_type: 'External',
    business_title: 'Test Analyst', agency: 'TEST AGENCY', work_location: 'Test Location',
    job_description: 'Analyze test records.', salary_range_from: '45000.25', salary_range_to: '51000',
    salary_frequency: 'Annual', posting_date: '2026-12-08T00:00:00.000' }]));
  await withServer(upstream, async url => {
    const response = await submit(url, request);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ source: 'nyc_open_data', missingIds: ['812346'], rows: [{
      job_id: '812345', job_info: { title: 'Test Analyst', posted_at: '2026-12-08' },
      salary_info: { min_salary: 45000.25, max_salary: 51000, pay_period: 'Annual' },
      company_info: { name: 'TEST AGENCY' }, source_provenance: { dataset_id: 'kpav-sd4t', identifier_namespace: 'nyc_job_id' },
    }] });
    expect(upstream).toHaveBeenCalledOnce();
    const [target, options] = upstream.mock.calls[0] as unknown as [URL, RequestInit];
    expect(target.origin).toBe('https://data.cityofnewyork.us');
    expect(target.searchParams.get('$where')).toMatch(/posting_type = 'External'.*'812345','812346'/);
    expect(options.redirect).toBe('error');
  });
});

test('NYC jobs mode rejects conflicting sources and LinkedIn URLs before calling any upstream', async () => {
  const upstream = vi.fn(async () => Response.json([]));
  await withServer(upstream, async url => {
    for (const input of [{ ...request, sourceData: { jobs: [] } },
      { ...request, job_id: ['https://www.linkedin.com/jobs/view/812345/'] }]) {
      expect((await submit(url, input)).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
  });
});

test('NYC jobs mode surfaces unexpected rows and publisher rate limits as upstream failures', async () => {
  const upstream = vi.fn(async () => Response.json([{ job_id: '812345', posting_type: 'Internal' }]));
  await withServer(upstream, async url => {
    expect((await submit(url, request)).status).toBe(502);
    upstream.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const limited = await submit(url, request);
    expect(limited.status).toBe(503);
    expect(await limited.json()).toMatchObject({ error: { code: 'NYC_SOURCE_RATE_LIMITED' } });
  });
});

function submit(url: string, input: object) {
  return fetch(`${url}/api/actors/15-job-detail/run`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
}

async function withServer(nycJobsFetch: typeof fetch, action: (url: string) => Promise<void>, enableNyc = true): Promise<void> {
  const server = createServer({ nycJobsFetch, experimentalNycJobs: enableNyc });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await action(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}
