# Actor 01 — Acceptance Tests & Dependency Gate

All acceptance tests below are required before Actor 01 can transition from `BLOCKED` / `SYNTHETIC_TEST_PASSED` to `VERIFIED`.

| Test ID | Scenario | Input | Required Pass Criteria | Current Status |
|---|---|---|---|---|
| `AT-01` | Live extraction by username | `{"username": "<consented_slug>", "includeEmail": false}` | Returns HTTP/Actor exit 0 from permitted live source; populates all available `basic_info` (28 keys), `experience`, `education`, `projects`, `certifications`, `languages`; matches independent LinkedIn check | `BLOCKED` |
| `AT-02` | Live extraction by profile URL | `{"username": "https://www.linkedin.com/in/<consented_slug>/", "includeEmail": false}` | Normalized result matches `AT-01` identically | `BLOCKED` |
| `AT-03` | Live extraction by member URN | `{"username": "<consented_urn>", "includeEmail": false}` | Resolves member URN without cookies and matches `AT-01` | `BLOCKED` |
| `AT-04` | Complete vs incomplete profiles | Minimal profile (empty `about`, empty `projects`, missing `postal_code`) | Empty/missing optional scalars do not fabricate values; missing booleans/ints stay `null` unless directly observed | `SYNTHETIC_TEST_PASSED` (HTML only) |
| `AT-05` | Long work & education histories | Profile with 5+ roles and 2+ degrees | All roles, `duration`, `start_date`/`end_date`, `skills[]`, `school_id`, `school_logo_url` preserved accurately | `MISSING` / `BLOCKED` |
| `AT-06` | Invalid identifier rejection | `{"username": "https://google.com/"}` or array input | Fails cleanly with `VALIDATION_ERROR` and zero dataset pollution | `SYNTHETIC_TEST_PASSED` |
| `AT-07` | Nonexistent profile handling | `{"username": "nonexistent-user-xyz-99999"}` | Fails or returns explicit not-found error; never falls back to synthetic fixture | `SYNTHETIC_TEST_PASSED` (cloud run `jMVPbgfcdQ2k5Kmk2`) |
| `AT-08` | Email inclusion & exclusion | `includeEmail: false` vs `true` | `email` is always `null` when `includeEmail: false`; only populated with verified/permitted email when `true` | `SYNTHETIC_TEST_PASSED` |
| `AT-09` | Repeated run consistency | 3 repeated runs on same profile | Deterministic field values across runs; P50/P95 latency recorded | `PLANNED` (blocked on live source) |
| `AT-10` | Cloud execution, cost & memory parity | 256 MB / 128 MB cloud run | Runtime <= 3.5s, compute + source cost <= \$0.005/profile | `BLOCKED` (live) |
