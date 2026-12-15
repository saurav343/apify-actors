function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function pageShell(title: string, badge: string, bodyHtml: string, jsonLd?: Record<string, unknown>, ogDesc?: string): string {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(ogDesc ?? `${title} — Controlled local verification fixture (not live LinkedIn data).`);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle} | Controlled Verification Sandbox</title>
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
    <style>
      body{font:14px/1.55 system-ui,-apple-system,sans-serif;color:#1e293b;background:#f8fafc;margin:0;padding:32px}
      main{max-width:860px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px}
      .badge{display:inline-block;padding:3px 10px;border-radius:999px;background:#eef2ff;color:#3730a3;font-size:12px;font-weight:600;margin-bottom:12px}
      section{margin-top:22px;padding-top:18px;border-top:1px solid #e2e8f0}
      article[data-item]{padding:12px;border:1px solid #e2e8f0;border-radius:8px;margin-top:10px;background:#f8fafc}
      [data-nested-item]{margin-top:8px;margin-left:18px;padding:8px 12px;border-left:3px solid #6366f1;background:#fff}
      .skill-tag{display:inline-block;padding:3px 9px;border-radius:6px;background:#e0e7ff;color:#312e81;margin:0 6px 6px 0;font-size:12px}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e2e8f0}
    </style>
  </head>
  <body data-controlled-source="phase2-local-fixture">
    <nav aria-label="Sandbox navigation">Controlled Local Sandbox · Not LinkedIn</nav>
    <div class="badge">${escapeHtml(badge)}</div>
    ${bodyHtml}
    <footer>Controlled Verification Fixture · Do not treat as live LinkedIn records.</footer>
  </body>
</html>`;
}

interface ControlledProfile {
  slug: string;
  fullname: string;
  headline: string;
  location: string;
  company: string;
  about: string;
  followers: string;
  connections: string;
  skills: string[];
  experiences: { title: string; company: string; duration: string; skills: string }[];
  education: { school: string; degree: string; duration: string }[];
}

const CONTROLLED_PROFILES: Record<string, ControlledProfile> = {
  'controlled-aarav': {
    slug: 'controlled-aarav',
    fullname: 'Aarav Mehta (Controlled Sandbox)',
    headline: 'Staff Data Platform Engineer · Controlled Verification Fixture',
    location: 'Bengaluru, Karnataka, India',
    company: 'Veridian Controlled Labs',
    about: 'Builds schema-validated data pipelines inside local controlled environments.',
    followers: '12450',
    connections: '500',
    skills: ['TypeScript', 'Python', 'PostgreSQL', 'Schema Validation'],
    experiences: [
      { title: 'Staff Data Platform Engineer', company: 'Veridian Controlled Labs', duration: '2023 - Present', skills: 'TypeScript, PostgreSQL, Pipelines' },
      { title: 'Senior Backend Engineer', company: 'Northstar Systems', duration: '2020 - 2023', skills: 'Python, Distributed Systems' },
    ],
    education: [
      { school: 'National Institute of Engineering', degree: 'B.E. Computer Science', duration: '2016 - 2020' },
    ],
  },
  'controlled-priya': {
    slug: 'controlled-priya',
    fullname: 'Priya Nair (Controlled Sandbox)',
    headline: 'Principal ML Infrastructure Architect · Controlled Fixture',
    location: 'Pune, Maharashtra, India',
    company: 'Veridian Controlled Labs',
    about: 'Leads local-first inference tooling and reproducible evaluation harnesses.',
    followers: '8320',
    connections: '480',
    skills: ['PyTorch', 'ONNX', 'Rust', 'MLOps'],
    experiences: [
      { title: 'Principal ML Architect', company: 'Veridian Controlled Labs', duration: '2022 - Present', skills: 'PyTorch, MLOps, Evaluation' },
    ],
    education: [
      { school: 'Pune Institute of Technology', degree: 'M.Tech Artificial Intelligence', duration: '2017 - 2019' },
    ],
  },
};

function getControlledProfile(slug: string): ControlledProfile | undefined {
  const exact = CONTROLLED_PROFILES[slug];
  if (exact) return exact;
  const benchMatch = /^controlled-bench-(\d{1,4})$/u.exec(slug);
  if (!benchMatch?.[1]) return undefined;
  const num = Number(benchMatch[1]);
  if (!Number.isInteger(num) || num < 1 || num > 1000) return undefined;
  const padded = String(num).padStart(3, '0');
  return {
    slug,
    fullname: `Benchmark Sandbox Profile ${padded}`,
    headline: `Controlled Worker Benchmark #${padded} · Automated Stress Test`,
    location: num % 2 === 0 ? 'Pune, Maharashtra, India' : 'Bengaluru, Karnataka, India',
    company: 'Veridian Controlled Labs',
    about: `Deterministic controlled benchmark profile #${padded} for Browser Tab Pool validation.`,
    followers: String(1000 + num * 10),
    connections: String(300 + (num % 200)),
    skills: ['TypeScript', 'Tab Pooling', 'Schema Validation'],
    experiences: [
      { title: `Platform Engineer ${padded}`, company: 'Veridian Controlled Labs', duration: '2023 - Present', skills: 'TypeScript, Tab Pooling' },
    ],
    education: [
      { school: 'National Institute of Engineering', degree: 'B.E. Computer Science', duration: '2016 - 2020' },
    ],
  };
}

export function renderControlledSandboxPage(pathname: string, searchParams: URLSearchParams): { html: string; title: string } | undefined {
  if (pathname === '/controlled/profiles' || pathname.startsWith('/controlled/profiles/')) {
    const slug = pathname.slice('/controlled/profiles/'.length).replace(/\/$/u, '') || 'controlled-aarav';
    if (pathname.endsWith('/posts')) {
      const profileSlug = slug.replace(/\/posts$/u, '');
      return {
        title: `Posts by ${profileSlug}`,
        html: pageShell(
          `Controlled Posts — ${profileSlug}`,
          'Controlled Sandbox · Profile Posts',
          `<main id="post-root">
            <h1>Posts by ${escapeHtml(profileSlug)}</h1>
            <section data-section="posts">
              <article data-item>
                <span data-field="post_id">900001</span>
                <span data-field="author">${escapeHtml(profileSlug)}</span>
                <span data-field="username">${escapeHtml(profileSlug)}</span>
                <time data-field="posted_at">2026-12-10T09:30:00Z</time>
                <p data-field="text">Published a local JSON Schema validation benchmark for contract testing.</p>
                <span data-field="likes_count">142</span>
              </article>
              <article data-item>
                <span data-field="post_id">900002</span>
                <span data-field="author">${escapeHtml(profileSlug)}</span>
                <span data-field="username">${escapeHtml(profileSlug)}</span>
                <time data-field="posted_at">2026-12-08T14:15:00Z</time>
                <p data-field="text">Keeping Mode A and Mode B isolated behind an explicit contract reduces regressions.</p>
                <span data-field="likes_count">98</span>
              </article>
            </section>
          </main>`,
        ),
      };
    }

    const p = getControlledProfile(slug);
    if (!p) {
      return {
        title: `Profile Not Found — ${slug}`,
        html: pageShell(
          `Not Found: ${slug}`,
          'Controlled Sandbox · Not Found',
          `<main id="not-found-root"><h1>Controlled Profile Not Found</h1><p>No controlled sandbox fixture exists for "${escapeHtml(slug)}".</p></main>`,
        ),
      };
    }
    return {
      title: p.fullname,
      html: pageShell(
        p.fullname,
        'Controlled Sandbox Profile Fixture',
        `<main id="profile-root">
          <header>
            <h1 data-field="fullname">${escapeHtml(p.fullname)}</h1>
            <p data-field="headline">${escapeHtml(p.headline)}</p>
            <p data-field="location">${escapeHtml(p.location)}</p>
            <p data-field="company">${escapeHtml(p.company)}</p>
            <p data-field="about">${escapeHtml(p.about)}</p>
            <dl>
              <dt>Followers</dt><dd data-field="followers">${escapeHtml(p.followers)}</dd>
              <dt>Connections</dt><dd data-field="connections">${escapeHtml(p.connections)}</dd>
              <dt>Username</dt><dd data-field="public_identifier">${escapeHtml(slug)}</dd>
            </dl>
          </header>
          <section data-section="experience">
            <h2>Experience</h2>
            ${p.experiences.map(e => `<article data-item>
              <h3 data-field="title">${escapeHtml(e.title)}</h3>
              <span data-field="company">${escapeHtml(e.company)}</span>
              <time data-field="duration">${escapeHtml(e.duration)}</time>
              <p data-field="skills" data-list>${escapeHtml(e.skills)}</p>
            </article>`).join('')}
          </section>
          <section data-section="education">
            <h2>Education</h2>
            ${p.education.map(ed => `<article data-item>
              <h3 data-field="school">${escapeHtml(ed.school)}</h3>
              <span data-field="degree">${escapeHtml(ed.degree)}</span>
              <time data-field="duration">${escapeHtml(ed.duration)}</time>
            </article>`).join('')}
          </section>
          <section data-section="projects">
            <h2>Projects</h2>
            <article data-item>
              <h3 data-field="name">Controlled Schema Validator</h3>
              <p data-field="description">Deterministic AJV + DOM extraction contract test harness.</p>
            </article>
          </section>
          <section data-section="certifications">
            <h2>Certifications</h2>
            <article data-item>
              <h3 data-field="name">Local Browser Verification Standard</h3>
              <span data-field="issuer">Controlled QA Lab</span>
              <time data-field="issued_date">2026-11</time>
            </article>
          </section>
          <section data-section="languages">
            <h2>Languages</h2>
            <article data-item>
              <span data-field="language">English</span>
              <span data-field="proficiency">Professional working proficiency</span>
            </article>
          </section>
          <section aria-label="Skills">
            <h2>Skills</h2>
            ${p.skills.map(s => `<span class="skill-tag">${escapeHtml(s)}</span>`).join('')}
          </section>
        </main>`,
        {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: p.fullname,
          jobTitle: p.headline,
          description: p.about,
        },
        p.about,
      ),
    };
  }

  if (pathname === '/controlled/search/profiles') {
    const q = searchParams.get('q') ?? 'Engineer';
    const items = Object.values(CONTROLLED_PROFILES);
    return {
      title: `Controlled Profile Search — ${q}`,
      html: pageShell(
        `Profile Search: ${q}`,
        'Controlled Sandbox · Profile Search',
        `<main id="profile-root">
          <h1>Profile Search Results for "${escapeHtml(q)}"</h1>
          <section data-section="profiles">
            ${items.map(p => `<article data-item>
              <h3 data-field="fullname">${escapeHtml(p.fullname)}</h3>
              <p data-field="headline">${escapeHtml(p.headline)}</p>
              <span data-field="location">${escapeHtml(p.location)}</span>
              <span data-field="public_identifier">${escapeHtml(p.slug)}</span>
            </article>`).join('')}
          </section>
        </main>`,
      ),
    };
  }

  if (pathname.startsWith('/controlled/companies/')) {
    const clean = pathname.slice('/controlled/companies/'.length).replace(/\/$/u, '');
    if (clean.endsWith('/employees')) {
      const slug = clean.replace(/\/employees$/u, '');
      return {
        title: `Employees — ${slug}`,
        html: pageShell(
          `Employees: ${slug}`,
          'Controlled Sandbox · Company Employees',
          `<main id="company-root">
            <h1>Team Directory — ${escapeHtml(slug)}</h1>
            <section data-section="employees">
              ${Object.values(CONTROLLED_PROFILES).map(p => `<article data-item>
                <h3 data-field="fullname">${escapeHtml(p.fullname)}</h3>
                <span data-field="public_identifier">${escapeHtml(p.slug)}</span>
                <span data-field="company">${escapeHtml(slug)}</span>
                <p data-field="headline">${escapeHtml(p.headline)}</p>
                <span data-field="location">${escapeHtml(p.location)}</span>
              </article>`).join('')}
            </section>
          </main>`,
        ),
      };
    }
    if (clean.endsWith('/posts')) {
      const slug = clean.replace(/\/posts$/u, '');
      return {
        title: `Company Posts — ${slug}`,
        html: pageShell(
          `Company Posts: ${slug}`,
          'Controlled Sandbox · Company Posts',
          `<main id="post-root">
            <h1>Updates from ${escapeHtml(slug)}</h1>
            <section data-section="posts">
              <article data-item>
                <span data-field="post_id">900001</span>
                <span data-field="company_identifier">${escapeHtml(slug)}</span>
                <span data-field="author">${escapeHtml(slug)}</span>
                <time data-field="posted_at">2026-12-12T10:00:00Z</time>
                <p data-field="text">Released controlled benchmark fixtures v2.0 for deterministic QA.</p>
                <span data-field="likes_count">215</span>
              </article>
            </section>
          </main>`,
        ),
      };
    }
    return {
      title: `Company Details — ${clean}`,
      html: pageShell(
        'Veridian Controlled Labs',
        'Controlled Sandbox Company Fixture',
        `<main id="company-root">
          <h1 data-field="company_name">Veridian Controlled Labs</h1>
          <p data-field="headline">Deterministic Data Tooling & Verification Research</p>
          <p data-field="about">Builds controlled HTML/JSON verification suites for browser automation testing.</p>
          <dl>
            <dt>Industry</dt><dd data-field="industry">Software Infrastructure</dd>
            <dt>Website</dt><dd data-field="website">http://127.0.0.1:8788/controlled/companies/${escapeHtml(clean)}</dd>
            <dt>Location</dt><dd data-field="location">Bengaluru, India</dd>
            <dt>Employees</dt><dd data-field="employee_count">180</dd>
            <dt>Followers</dt><dd data-field="follower_count">9400</dd>
            <dt>Founded</dt><dd data-field="founded">2021</dd>
          </dl>
        </main>`,
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: 'Veridian Controlled Labs',
          description: 'Builds controlled HTML/JSON verification suites for browser automation testing.',
        },
      ),
    };
  }

  if (pathname === '/controlled/search/companies') {
    const q = searchParams.get('q') ?? 'Labs';
    return {
      title: `Controlled Company Search — ${q}`,
      html: pageShell(
        `Company Search: ${q}`,
        'Controlled Sandbox · Company Search',
        `<main id="company-root">
          <h1>Company Search Results for "${escapeHtml(q)}"</h1>
          <section data-section="companies">
            <article data-item>
              <h3 data-field="name">Veridian Controlled Labs</h3>
              <span data-field="public_identifier">controlled-acme</span>
              <span data-field="industry">Software Infrastructure</span>
              <span data-field="description">Builds controlled HTML/JSON verification suites for browser automation testing.</span>
              <span data-field="location">Bengaluru, India</span>
            </article>
            <article data-item>
              <h3 data-field="name">Northstar Controlled Systems</h3>
              <span data-field="public_identifier">controlled-northstar</span>
              <span data-field="industry">Cloud Platforms</span>
              <span data-field="description">Provides local-first controlled integration fixtures.</span>
              <span data-field="location">Pune, India</span>
            </article>
          </section>
        </main>`,
      ),
    };
  }

  if (pathname === '/controlled/search/jobs') {
    const q = searchParams.get('q') ?? 'Engineer';
    return {
      title: `Controlled Jobs — ${q}`,
      html: pageShell(
        `Job Search: ${q}`,
        'Controlled Sandbox · Job Search',
        `<main id="job-root">
          <h1>Job Search Results for "${escapeHtml(q)}"</h1>
          <table>
            <thead><tr><th>title</th><th>company</th><th>location</th><th>employment_type</th></tr></thead>
            <tbody>
              <tr><td>Controlled Systems Engineer</td><td>Veridian Controlled Labs</td><td>Bengaluru, India</td><td>Full-time</td></tr>
              <tr><td>Playwright QA Engineer</td><td>Northstar Controlled Systems</td><td>Remote</td><td>Contract</td></tr>
            </tbody>
          </table>
        </main>`,
      ),
    };
  }

  if (pathname.startsWith('/controlled/jobs/')) {
    const jobId = pathname.slice('/controlled/jobs/'.length).replace(/\/$/u, '');
    return {
      title: `Job Detail — ${jobId}`,
      html: pageShell(
        'Senior Systems Engineer',
        'Controlled Sandbox · Job Detail',
        `<main id="job-root">
          <span data-field="public_identifier">${escapeHtml(jobId)}</span>
          <h1 data-field="title">Senior Systems Engineer</h1>
          <p data-field="company">Veridian Controlled Labs</p>
          <p data-field="location">Bengaluru, India</p>
          <span data-field="employment_type">Full-time</span>
          <span data-field="salary">INR 36L - 44L</span>
          <time data-field="posted_at">2026-12-11</time>
          <p data-field="about">Design reliable browser extraction pipelines with deterministic schema validation.</p>
        </main>`,
        {
          '@context': 'https://schema.org',
          '@type': 'JobPosting',
          name: 'Senior Systems Engineer',
          employmentType: 'Full-time',
          datePosted: '2026-12-11',
          description: 'Design reliable browser extraction pipelines with deterministic schema validation.',
        },
      ),
    };
  }

  if (pathname.startsWith('/controlled/posts/') || pathname === '/controlled/search/posts') {
    const postId = pathname.startsWith('/controlled/posts/')
      ? pathname.slice('/controlled/posts/'.length).replace(/\/$/u, '')
      : '900001';
    const mode = searchParams.get('view') ?? 'post';
    if (mode === 'reactions') {
      return {
        title: `Reactions — ${postId}`,
        html: pageShell(
          `Post Reactions: ${postId}`,
          'Controlled Sandbox · Reactions',
          `<main id="post-root">
            <h1>Reactions for Post ${escapeHtml(postId)}</h1>
            <section data-section="reactions">
              <article data-item><span data-field="post_id">900001</span><span data-field="username">controlled-aarav</span><strong data-field="reactor_name">Aarav Mehta</strong><span data-field="reaction_type">LIKE</span></article>
              <article data-item><span data-field="post_id">900001</span><span data-field="username">controlled-priya</span><strong data-field="reactor_name">Priya Nair</strong><span data-field="reaction_type">CELEBRATE</span></article>
            </section>
          </main>`,
        ),
      };
    }
    if (mode === 'comments') {
      return {
        title: `Comments — ${postId}`,
        html: pageShell(
          `Post Comments: ${postId}`,
          'Controlled Sandbox · Comments',
          `<main id="post-root">
            <h1>Comments for Post ${escapeHtml(postId)}</h1>
            <section data-section="comments">
              <article data-item>
                <span data-field="post_id">900001</span>
                <span data-field="username">controlled-priya</span>
                <span data-field="comment_id">8001</span>
                <strong data-field="author">Priya Nair</strong>
                <p data-field="text">Clean contract boundaries make Phase 2 extraction easy to test.</p>
                <div data-nested-item><span data-field="comment_id">8002</span><strong data-field="author">Aarav Mehta</strong><span data-field="text">Agreed, zero schema drift!</span></div>
              </article>
            </section>
          </main>`,
        ),
      };
    }
    if (mode === 'reshares') {
      return {
        title: `Reshares — ${postId}`,
        html: pageShell(
          `Post Reshares: ${postId}`,
          'Controlled Sandbox · Reshares',
          `<main id="post-root">
            <h1>Reshares for Post ${escapeHtml(postId)}</h1>
            <section data-section="reshares">
              <article data-item><span data-field="post_id">900001</span><strong data-field="author">Rohan Verma</strong><p data-field="text">Worth reading on dual-pipeline validation.</p></article>
            </section>
          </main>`,
        ),
      };
    }
    if (pathname === '/controlled/search/posts') {
      const q = searchParams.get('q') ?? 'controlled';
      return {
        title: `Controlled Post Search — ${q}`,
        html: pageShell(
          `Post Search: ${q}`,
          'Controlled Sandbox · Post Search',
          `<main id="post-root">
            <h1>Post Search Results for "${escapeHtml(q)}"</h1>
            <section data-section="posts">
              <article data-item>
                <span data-field="post_id">900001</span>
                <span data-field="author">Aarav Mehta</span>
                <time data-field="posted_at">2026-12-12T08:00:00Z</time>
                <p data-field="text">Controlled benchmark study for ${escapeHtml(q)} workflows.</p>
                <span data-field="likes_count">184</span>
              </article>
            </section>
          </main>`,
        ),
      };
    }
    return {
      title: `Post Detail — ${postId}`,
      html: pageShell(
        `Controlled Post ${postId}`,
        'Controlled Sandbox · Post Detail',
        `<main id="post-root">
          <span data-field="post_id">900001</span>
          <h1 data-field="fullname">Aarav Mehta (Controlled Sandbox)</h1>
          <time data-field="posted_at">2026-12-12T08:00:00Z</time>
          <p data-field="about">Demonstrating Phase 2 universal DOM + structured metadata extraction on a controlled loopback post fixture.</p>
          <dl>
            <dt>Likes</dt><dd data-field="likes_count">184</dd>
            <dt>Comments</dt><dd data-field="comments_count">24</dd>
            <dt>Reshares</dt><dd data-field="reshares_count">12</dd>
          </dl>
        </main>`,
      ),
    };
  }

  return undefined;
}
