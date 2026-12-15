import { describe, expect, it } from 'vitest';
import { extractFromHtml } from '../src/index.ts';
import type { ExtractionRecipe, LocalAiMapper } from '../src/index.ts';

const CONTROLLED_PROFILE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <title>Aarav Sharma — Controlled Sandbox Profile</title>
    <link rel="canonical" href="http://127.0.0.1:8788/controlled/profiles/controlled-aarav" />
    <meta property="og:title" content="Aarav Sharma" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Person",
        "name": "Aarav Sharma",
        "jobTitle": "Principal Distributed Systems Engineer",
        "description": "Designs deterministic data processing pipelines.",
        "image": "http://127.0.0.1:8788/controlled/assets/aarav.png"
      }
    </script>
  </head>
  <body>
    <nav>Navigation noise ignored</nav>
    <main id="profile-root">
      <header>
        <h1 data-field="fullname">Aarav Sharma</h1>
        <p data-field="headline">Principal Distributed Systems Engineer</p>
        <span data-field="location">Bengaluru, India</span>
        <span data-field="followers">14.2K</span>
        <span data-field="connections">500</span>
      </header>
      <section data-section="experience">
        <article data-item class="exp-card">
          <h3 data-field="title">Principal Engineer</h3>
          <span data-field="company">Controlled Systems Pvt Ltd</span>
          <time data-field="duration">2022 - Present</time>
          <p data-field="skills" data-list>TypeScript, Distributed Systems, PostgreSQL</p>
        </article>
        <article data-item class="exp-card">
          <h3 data-field="title">Senior Software Engineer</h3>
          <span data-field="company">DataCraft Labs</span>
          <time data-field="duration">2019 - 2022</time>
        </article>
      </section>
      <section data-section="education">
        <article data-item class="edu-card">
          <h3 data-field="school">Indian Institute of Technology Delhi</h3>
          <span data-field="degree">B.Tech Computer Science</span>
          <time data-field="duration">2015 - 2019</time>
        </article>
      </section>
      <section aria-label="skills">
        <span class="skill-tag">TypeScript</span>
        <span class="skill-tag">Playwright</span>
      </section>
    </main>
    <footer>Footer noise ignored</footer>
  </body>
</html>`;

const CONTROLLED_COMMENTS_HTML = `<!doctype html>
<html>
  <body>
    <main>
      <section data-section="comments">
        <article data-item class="comment-card">
          <strong data-field="author">Priya Nair</strong>
          <p data-field="text">Great breakdown of schema validation!</p>
          <div data-nested-item>
            <strong data-field="author">Aarav Sharma</strong>
            <span data-field="text">Thanks Priya!</span>
          </div>
        </article>
        <article data-item class="comment-card">
          <strong data-field="author">Rohan Verma</strong>
          <p data-field="text">Does this support export contracts too?</p>
        </article>
      </section>
    </main>
  </body>
</html>`;

const CONTROLLED_JOBS_TABLE_HTML = `<!doctype html>
<html>
  <body>
    <main>
      <h1>Controlled Job Listings</h1>
      <table id="jobs-table">
        <thead>
          <tr><th>title</th><th>company</th><th>location</th><th>employment_type</th></tr>
        </thead>
        <tbody>
          <tr><td>Backend Engineer</td><td>Controlled Systems</td><td>Remote</td><td>Full-time</td></tr>
          <tr><td>QA Automation Lead</td><td>Controlled Systems</td><td>Bengaluru</td><td>Full-time</td></tr>
        </tbody>
      </table>
    </main>
  </body>
</html>`;

describe('universal browser extraction engine', () => {
  it('performs DOM analysis, metadata, semantic fields, nested sections, and field provenance for Actor 01', async () => {
    const extracted = await extractFromHtml(CONTROLLED_PROFILE_HTML, {
      actorId: '01-profile-detail',
      url: 'http://127.0.0.1:8788/controlled/profiles/controlled-aarav',
      input: { username: 'controlled-aarav' },
    });

    expect(extracted.domAnalysis.mainSelector).toBe('#profile-root');
    expect(extracted.domAnalysis.noiseRemovedCount).toBeGreaterThanOrEqual(2);
    expect(extracted.collection).toBe('profiles');
    expect(extracted.fieldProvenance['fullname']?.strategy).toBe('structured_metadata');
    expect(extracted.fieldProvenance['skills']?.strategy).toBe('semantic_dom');

    const profile = extracted.collectionPayload['profiles']?.[0];
    expect(profile).toBeDefined();
    expect(profile?.['fullname']).toBe('Aarav Sharma');
    expect(profile?.['follower_count']).toBe(14200);
    expect(Array.isArray(profile?.['experience'])).toBe(true);
    expect((profile?.['experience'] as unknown[])).toHaveLength(2);
    expect(Array.isArray(profile?.['education'])).toBe(true);
    expect(profile?.['top_skills']).toEqual(['TypeScript', 'Playwright']);
  });

  it('extracts nested replies and repeated engagement items for Actor 19', async () => {
    const extracted = await extractFromHtml(CONTROLLED_COMMENTS_HTML, {
      actorId: '19-post-engagements',
      url: 'http://127.0.0.1:8788/controlled/posts/900001',
      input: { post_urls: ['900001'] },
    });

    expect(extracted.collection).toBe('comments');
    const comments = extracted.collectionPayload['comments'] ?? [];
    expect(comments).toHaveLength(2);
    expect(comments[0]?.['author']).toEqual({ name: 'Priya Nair' });
    expect(Array.isArray(comments[0]?.['replies'])).toBe(true);
    expect((comments[0]?.['replies'] as { author: { name: string } }[])[0]?.author).toEqual({ name: 'Aarav Sharma' });
  });

  it('extracts structured tables cleanly for Job Search (Actor 14)', async () => {
    const extracted = await extractFromHtml(CONTROLLED_JOBS_TABLE_HTML, {
      actorId: '14-jobs-search',
      url: 'http://127.0.0.1:8788/controlled/jobs',
      input: { keyword: 'Engineer' },
    });

    expect(extracted.tables).toHaveLength(1);
    expect(extracted.collection).toBe('jobs');
    const jobs = extracted.collectionPayload['jobs'] ?? [];
    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.['title']).toBe('Backend Engineer');
    expect(jobs[1]?.['location']).toBe('Bengaluru');
  });

  it('applies reusable visual extraction recipes and optional local AI fallback cleanly', async () => {
    const customHtml = `<html><body><main><div class="custom-title">Acme Controlled Corp</div><span class="custom-loc">Pune</span></main></body></html>`;
    const recipe: ExtractionRecipe = {
      id: 'recipe-custom-co',
      name: 'Controlled Company Card',
      version: 1,
      hostPattern: '127.0.0.1',
      actorIds: ['02-company-detail'],
      mode: 'single',
      fields: [
        { fieldPath: 'company_name', selector: '.custom-title' },
        { fieldPath: 'location_text', selector: '.custom-loc' },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const mockLocalAi: LocalAiMapper = {
      name: 'mock-local-ai',
      async mapFields(req) {
        if (req.targetFields.includes('about')) {
          return { about: { value: 'Mapped by local-first AI helper', selector: 'main', confidence: 0.7 } };
        }
        return {};
      },
    };

    const extracted = await extractFromHtml(customHtml, {
      actorId: '02-company-detail',
      url: 'http://127.0.0.1:8788/controlled/companies/custom',
      input: { company_name: 'custom-co' },
      recipes: [recipe],
      aiMapper: mockLocalAi,
    });

    expect(extracted.recipeId).toBe('recipe-custom-co');
    expect(extracted.fieldProvenance['company_name']?.strategy).toBe('recipe');
    expect(extracted.fieldProvenance['about']?.strategy).toBe('local_ai');
    expect(extracted.collectionPayload['companies']?.[0]?.['name']).toBe('Acme Controlled Corp');
    expect(extracted.collectionPayload['companies']?.[0]?.['headquarters']).toBe('Pune');
  });

  it('extracts individual profile pages as normalized profile records for Actor 05 Profile Batch (Defect 1 regression)', async () => {
    const aarav = await extractFromHtml(CONTROLLED_PROFILE_HTML, {
      actorId: '05-profile-batch',
      url: 'http://127.0.0.1:8788/controlled/profiles/controlled-aarav',
      input: { usernames: ['controlled-aarav', 'controlled-priya'] },
    });

    expect(aarav.collection).toBe('profiles');
    const profiles = aarav.collectionPayload['profiles'] ?? [];
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.['public_identifier']).toBe('controlled-aarav');
    expect(profiles[0]?.['username']).toBe('controlled-aarav');
    expect(profiles[0]?.['fullname']).toBe('Aarav Sharma');
    expect(profiles[0]?.['profile_url']).toBeUndefined();
    expect(profiles[0]?.['source_url']).toBe('http://127.0.0.1:8788/controlled/profiles/controlled-aarav');
    expect(Array.isArray(profiles[0]?.['experience'])).toBe(true);
  });

  it('never populates linkedin_url or company_url with non-LinkedIn external URLs', async () => {
    const wikidataHtml = `<!doctype html><html><head><link rel="canonical" href="https://www.wikidata.org/wiki/Q2283" /><meta property="og:title" content="Microsoft" /><meta name="description" content="American multinational technology corporation" /></head><body><main id="content"><h1>Microsoft (Q2283)</h1></main></body></html>`;
    const extracted = await extractFromHtml(wikidataHtml, {
      actorId: '02-company-detail',
      url: 'https://www.wikidata.org/wiki/Q2283',
      input: { identifier: ['wikidata:Q2283'] },
    });
    const company = extracted.collectionPayload['companies']?.[0];
    expect(company?.['name']).toBe('Microsoft (Q2283)');
    expect(company?.['description']).toBe('American multinational technology corporation');
    expect(company?.['company_url']).toBeUndefined();
    expect(company?.['linkedin_url']).toBeUndefined();
    expect(company?.['source_url']).toBe('https://www.wikidata.org/wiki/Q2283');
  });

  it('extracts structured Wikibase entity statements (#P856, #P571, #P452, #P159, #P17, #P1128, #P106, #P108, #P69)', async () => {
    const wikibaseCo = `<!doctype html><html><head><link rel="canonical" href="https://www.wikidata.org/wiki/Q2283" /></head><body>
      <main id="content">
        <h1 id="firstHeading"><span class="wikibase-title-label">Microsoft</span></h1>
        <div class="wikibase-entitytermsview-heading-description">American multinational technology corporation</div>
        <div class="wikibase-statementgroupview" id="P856"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value"><a href="https://www.microsoft.com/">https://www.microsoft.com/</a></div></div></div>
        <div class="wikibase-statementgroupview" id="P571"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">4 April 1975</div></div></div>
        <div class="wikibase-statementgroupview" id="P452"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">technology industry</div></div></div>
        <div class="wikibase-statementgroupview" id="P159"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">Redmond</div></div></div>
        <div class="wikibase-statementgroupview" id="P17"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">United States</div></div></div>
        <div class="wikibase-statementgroupview" id="P1128"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">221,000</div></div></div>
      </main></body></html>`;
    const coRes = await extractFromHtml(wikibaseCo, {
      actorId: '02-company-detail',
      url: 'https://www.wikidata.org/wiki/Q2283',
      input: { identifier: ['wikidata:Q2283'] },
    });
    const co = coRes.collectionPayload['companies']?.[0];
    expect(co?.['name']).toBe('Microsoft');
    expect(co?.['website']).toBe('https://www.microsoft.com/');
    expect(co?.['founded_year']).toBe(1975);
    expect(co?.['industries']).toEqual(['technology industry']);
    expect(co?.['employee_count']).toBe(221000);
    expect(co?.['locations']).toEqual({ headquarters: { city: 'Redmond', country: 'United States' } });

    const wikibasePerson = `<!doctype html><html><head><link rel="canonical" href="https://www.wikidata.org/wiki/Q937" /></head><body>
      <main id="content">
        <h1 id="firstHeading"><span class="wikibase-title-label">Albert Einstein</span></h1>
        <div class="wikibase-entitytermsview-heading-description">German-born theoretical physicist</div>
        <div class="wikibase-statementgroupview" id="P106"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">theoretical physicist</div></div></div>
        <div class="wikibase-statementgroupview" id="P108"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">ETH Zurich</div></div></div>
        <div class="wikibase-statementgroupview" id="P69"><div class="wikibase-statementview-mainsnak"><div class="wikibase-snakview-value">Luitpold-Gymnasium</div></div></div>
      </main></body></html>`;
    const pRes = await extractFromHtml(wikibasePerson, {
      actorId: '01-profile-detail',
      url: 'https://www.wikidata.org/wiki/Q937',
      input: { username: 'wikidata:Q937' },
    });
    const prof = pRes.collectionPayload['profiles']?.[0];
    expect(prof?.['fullname']).toBe('Albert Einstein');
    expect(prof?.['headline']).toBe('theoretical physicist');
    expect(prof?.['current_company']).toBe('ETH Zurich');
    expect((prof?.['experience'] as { company: string }[])[0]?.company).toBe('ETH Zurich');
    expect((prof?.['education'] as { school: string }[])[0]?.school).toBe('Luitpold-Gymnasium');
    expect(prof?.['profile_url']).toBeUndefined();
  });
});
