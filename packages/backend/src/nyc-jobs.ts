import { ActorError, isRow, type Row } from '@linkedin-actors/core';

export const nycJobsActor = '15-job-detail';
export const nycJobsSource = 'nyc_open_data';
const datasetId = 'kpav-sd4t';
const feed = `https://data.cityofnewyork.us/resource/${datasetId}.json`;
const terms = 'https://www.nyc.gov/opendata/get-started/FAQs';
const fields = ['job_id', 'posting_type', 'business_title', 'agency', 'work_location', 'job_description',
  'full_time_part_time_indicator', 'career_level', 'salary_range_from', 'salary_range_to', 'salary_frequency', 'posting_date'];
const maxIds = 10;
const maxFeedBytes = 2 * 1024 * 1024;

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function amount(value: unknown): number | undefined {
  const numeric = text(value);
  return numeric && /^\d{1,12}(?:\.\d{1,2})?$/.test(numeric) ? Number(numeric) : undefined;
}

function optionalFields(fields: Record<string, string | number | undefined>): Row {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

function normalizedJob(row: Row, id: string): Row {
  const employment = text(row['full_time_part_time_indicator']);
  const posted = text(row['posting_date']);
  const publishedDate = posted?.match(/^(\d{4}-\d{2}-\d{2})(?:T00:00:00(?:\.000)?)?$/)?.[1];
  const job = optionalFields({ title: text(row['business_title']), description: text(row['job_description']),
    location: text(row['work_location']), experience_level: text(row['career_level']), posted_at: publishedDate,
    employment_status: employment === 'F' ? 'Full-time' : employment === 'P' ? 'Part-time' : undefined });
  const company = optionalFields({ name: text(row['agency']) });
  const salary = optionalFields({ min_salary: amount(row['salary_range_from']), max_salary: amount(row['salary_range_to']),
    pay_period: text(row['salary_frequency']) });
  return { job_id: id, job_info: job,
    ...(Object.keys(company).length ? { company_info: company } : {}),
    ...(Object.keys(salary).length ? { salary_info: salary } : {}) };
}

async function readFeed(response: Response): Promise<unknown> {
  const invalid = () => new ActorError('NYC_SOURCE_BAD_RESPONSE', 'NYC Open Data returned an invalid or oversized response.');
  if (!response.headers.get('content-type')?.toLowerCase().startsWith('application/json') ||
    Number(response.headers.get('content-length')) > maxFeedBytes || !response.body) {
    await response.body?.cancel();
    throw invalid();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > maxFeedBytes) {
        await reader.cancel();
        throw invalid();
      }
      chunks.push(next.value);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes))) as unknown;
  } catch {
    throw invalid();
  } finally {
    reader.releaseLock();
  }
}

export async function acquireNycJobs(input: Row, fetchFeed: typeof fetch = fetch) {
  const selectors = input['job_id'];
  if (Object.keys(input).some(key => key !== 'job_id' && key !== 'sourceProvider') || !Array.isArray(selectors) ||
    selectors.length < 1 || selectors.length > maxIds ||
    selectors.some(value => typeof value !== 'string' || !/^[1-9]\d{0,11}$/.test(value.trim()))) {
    throw new ActorError('INVALID_INPUT', 'Use 1–10 numeric NYC Job IDs and select one source.');
  }
  const ids = [...new Set((selectors as string[]).map(value => value.trim()))];
  const url = new URL(feed);
  url.search = new URLSearchParams({ $select: fields.join(','),
    $where: `posting_type = 'External' AND job_id IN (${ids.map(id => `'${id}'`).join(',')})`, $limit: String(maxIds + 1) }).toString();
  let response: Response;
  try {
    response = await fetchFeed(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new ActorError('NYC_SOURCE_UNAVAILABLE', 'Could not connect to NYC Open Data.');
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429) throw new ActorError('NYC_SOURCE_RATE_LIMITED', 'NYC Open Data is rate limiting requests. Try again later.');
    throw new ActorError('NYC_SOURCE_UNAVAILABLE', `NYC Open Data returned HTTP ${response.status}.`);
  }
  const data = await readFeed(response);
  if (!Array.isArray(data) || data.length > ids.length) {
    throw new ActorError('NYC_SOURCE_BAD_RESPONSE', 'NYC Open Data returned an unexpected record count.');
  }
  const jobs = new Map<string, Row>();
  const wanted = new Set(ids);
  for (const record of data) {
    const id = isRow(record) ? record['job_id'] : undefined;
    if (!isRow(record) || typeof id !== 'string' || !wanted.has(id) || record['posting_type'] !== 'External' || jobs.has(id)) {
      throw new ActorError('NYC_SOURCE_BAD_RESPONSE', 'NYC Open Data returned an unrequested, duplicate or non-external job.');
    }
    jobs.set(id, normalizedJob(record, id));
  }
  return { actorInput: { job_id: ids, sourceData: { jobs: [...jobs.values()] } },
    missingIds: ids.filter(id => !jobs.has(id)),
    provenance: { publisher: 'New York City Department of Citywide Administrative Services (DCAS)',
      provider: 'NYC Open Data', dataset_id: datasetId, dataset_url: feed, usage_terms: terms,
      identifier_namespace: 'nyc_job_id', posting_scope: 'External', retrieved_at: new Date().toISOString() } };
}
