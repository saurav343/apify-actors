# MANDATORY ENGINEERING STANDARD — ALL 20 APIFY ACTORS

## Objective

Build independent, production-quality functional equivalents of API Maestro's 20 LinkedIn Actors.

First achieve verified competitor parity. Then improve accuracy, speed, reliability, usability, and cost.

The existing Actor 01 (`actor01-profile`) is only an infrastructure MVP and must not be represented as a completed live scraper.

---

## 1. Zero False Claims Policy

Never mark a feature as completed based solely on:

- Schema availability.
- Source code existence.
- Synthetic fixtures.
- Mocked API responses.
- Passing unit tests.
- Successful Docker builds.
- Successful cloud deployment.
- Hardcoded sample data.
- Empty or null output fields.
- Assumptions about the competitor.

A feature may receive `VERIFIED` status only when supported by appropriate real-world evidence.

Never fabricate data, test results, capabilities, metrics, or screenshots.

---

## 2. Permanent Capability Status System

Use these statuses consistently across all reports, matrices, and tracking sheets:

| Status | Meaning | Green Indicator? |
|---|---|---|
| `PLANNED` | Planned in roadmap/spec; no implementation yet | No |
| `MISSING` | Not present in schema or code | No |
| `SCHEMA_READY` | Field/model exists in schema, extraction not live | No |
| `IMPLEMENTED_UNTESTED` | Logic written, not yet executed against tests or live data | No |
| `SYNTHETIC_TEST_PASSED` | Verified only against synthetic/offline fixtures or mocks | No |
| `LIVE_TEST_PASSED` | Executed against real live data; accuracy not yet independently verified | No |
| `VERIFIED` | Live data extracted AND accuracy independently verified with recorded proof | **Yes (Only green status)** |
| `PARTIAL` | Partially implemented or narrower type/structure than target | No |
| `BLOCKED` | Cannot be implemented under project data-access or legal constraints | No |
| `FAILED` | Tested and failed | No |

Only `VERIFIED` receives a green completion indicator.

---

## 3. Evidence-First Development

Before implementing each Actor:

1. Study the competitor's documented functionality.
2. Inspect actual benchmark input and output.
3. Recursively analyze all observed fields and data types.
4. Identify missing capabilities.
5. Verify permitted data acquisition feasibility.
6. Create measurable acceptance criteria.
7. Implement the functionality.
8. Run real-world integration tests.
9. Compare results against the competitor and independently verified reference data.
10. Save the supporting evidence.

Do not wait for unrelated research tasks when local evidence is already available.

---

## 4. Competitor Functional Parity Rules (Example: Actor 01)

Use the downloaded API Maestro benchmark JSON as the initial reference contract.

For Actor 01, support all 6 observed top-level sections:

- `basic_info` (all 28 observed keys and nested `location` / `top_education_school` objects)
- `experience`
- `education`
- `projects`
- `certifications`
- `languages`

Match the competitor's input parameters, output field names, nested objects, arrays, date formats, identifiers, and missing-value behavior where appropriate.

- Do not merely create empty fields to satisfy schema comparison.
- Never treat missing boolean data as `false` or missing numeric data as `0` without evidence.

---

## 5. Data Acquisition Requirements

Prioritize solving actual live data acquisition before spending additional time on cosmetic UI changes, expanded schemas, or deployment.

Mandatory constraints:

- No Bright Data dependency.
- No paid third-party data APIs.
- No API Maestro Actor as our production backend.
- No customer LinkedIn passwords or cookies.
- Independent, maintainable extraction architecture.
- Use only permitted data sources and authorized access.
- Do not bypass authentication, access controls, or CAPTCHAs.
- Do not access proprietary source code without authorization.
- Process email information only where explicitly permitted.

If a required capability cannot be implemented under these constraints, mark it `BLOCKED` with documented technical reasons. Never hide an unresolved data-source limitation.

---

## 6. Real-World Testing

Use the same consented test profiles for competitor and our Actor.

Required test scenarios (where applicable to the Actor):

- Username input.
- Profile URL input.
- Supported URN input.
- Complete profiles.
- Incomplete profiles.
- Invalid identifiers.
- Nonexistent profiles.
- Missing optional fields.
- Long employment histories.
- Multiple education entries.
- Authorized email inclusion and exclusion.
- Data consistency across repeated runs.
- Error handling.
- Timeouts and retries.
- Cloud execution.

Use synthetic fixtures only for unit and regression testing, never as proof of live extraction.

Begin with a small approved benchmark sample and expand testing only after cost and data-access approval.

---

## 7. Performance Engineering

Measure actual:

- Execution time.
- Success rate.
- Field completeness.
- Field accuracy.
- Data freshness where verifiable.
- Memory consumption.
- CPU and compute usage.
- Cost per successful profile.
- Error rate.
- P50 and P95 latency when sample size permits.

Do not generalize from a single successful run. Target competitor-level performance or better without sacrificing accuracy.

---

## 8. Mandatory Evidence for Each Verified Capability

Record:

- Capability name.
- Implementation file and function.
- Test case ID.
- Actual test input.
- Expected output.
- Actual output.
- Independent verification method.
- Test execution timestamp.
- Apify run ID, where applicable.
- Result status.
- Known limitations.
- Evidence file path.

Redact unnecessary personal information and exclude all credentials from reports and repositories.

---

## 9. Mandatory Evidence Folder & Reports

Maintain the following evidence directory and mandatory reports for each Actor (e.g., `actor-01/evidence/`):

```text
actor-XX/
└── evidence/
    ├── competitor/
    │   ├── input.json
    │   ├── output.json          (PII redacted)
    │   └── run-log.txt
    ├── our-actor/
    │   ├── input.json
    │   ├── output.json
    │   └── run-log.txt
    ├── capability-matrix.json
    ├── field-comparison.json
    ├── field-mapping.json
    ├── live-test-results.json
    ├── feature-gap-analysis.md
    ├── acceptance-tests.md
    ├── accuracy-report.md
    ├── performance-report.md
    ├── cost-report.md
    ├── data-source-feasibility.md
    └── production-readiness.md
```

---

## 10. Definition of Done

An Actor is completed only when ALL of the following are satisfied:

1. Required functionality is actually implemented.
2. Permitted live data acquisition works.
3. All mandatory capabilities have supporting evidence (`VERIFIED`).
4. Competitor parity has been measured.
5. Accuracy requirements are met.
6. Unit, integration, and live tests pass.
7. Docker execution passes.
8. Apify Cloud execution passes.
9. Security checks pass.
10. Cost and performance requirements are verified.
11. Documentation is complete.
12. Commercial data usage permissions are verified.

If even one mandatory capability remains `BLOCKED`, `MISSING`, `SCHEMA_READY`, `PARTIAL`, `SYNTHETIC_TEST_PASSED`, or `FAILED`, do not declare the Actor fully completed and do not mark the Google Sheet completion checkbox.

**Priority order for every Actor:**
`Data acquisition -> Real extraction -> Accuracy -> Feature parity -> Performance -> Deployment`
