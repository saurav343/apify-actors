# Actor 01 — LinkedIn Profile Details Scraper (Authorized Source MVP)

A modular, strongly typed Python Apify Actor foundation for extracting structured LinkedIn profile data from **authorized sources** (`sourceHtml`, official LinkedIn OAuth self-profile API, or bundled synthetic test fixtures) without bypassing authentication, CAPTCHAs, or access controls.

Reference Actor analyzed: [`apimaestro/linkedin-profile-detail`](https://apify.com/apimaestro/linkedin-profile-detail)

## Current Scope & Blocker Notice

> **Important:** Live unauthenticated scraping of arbitrary LinkedIn profiles is **not** implemented. LinkedIn prohibits unauthorized automated scraping and restricts its official Profile API (`/v2/userinfo` / `/rest/identityMe`) to the currently authenticated OAuth member unless approved for a LinkedIn Partner Program.
>
> This MVP provides the complete, production-structured Actor foundation (validation, source abstraction, Schema.org JSON-LD + OpenGraph/meta + OAuth parsing, normalization, consent-gated email handling, Apify schemas, Docker configuration, and automated tests). Live third-party lookup requires integrating a permitted/licensed data provider into `src/sources/` once available.

## Architecture

```
actor01-profile/
├── .actor/
│   ├── actor.json              # Apify Actor metadata & schema links
│   ├── input_schema.json       # Apify Console input form & validation (schemaVersion 1)
│   ├── dataset_schema.json     # Dataset field definitions & table view
│   └── output_schema.json      # Actor output schema
├── src/
│   ├── __main__.py             # `python -m src` entrypoint
│   ├── main.py                 # Apify Actor lifecycle & `extract_profile_record()` pipeline
│   ├── core/                   # Typed errors, secret redaction logging, async retry
│   ├── models/                 # Pydantic v2 ActorInput & ProfileRecord schemas
│   ├── validators/             # Username / LinkedIn URL / member URN normalization
│   ├── sources/                # ProfileSource protocol + HTML, Fixture, OAuth sources
│   ├── parsers/                # JSON-LD, OpenGraph/meta, OAuth JSON parsers + identity check
│   └── normalizers/            # Field cleanup, skill dedupe, consent-gated email assembly
├── fixtures/
│   ├── profile.html            # Synthetic Schema.org ProfilePage HTML
│   └── expected_output.json    # Expected normalized dataset record
├── tests/                      # Unit & Apify SDK integration tests
├── INPUT.json                  # Local `apify run` test input
├── Dockerfile                  # Production `apify/actor-python:3.12` container
├── requirements.txt            # Runtime dependencies
└── requirements-dev.txt        # Test, lint, and type-check dependencies
```

## Input Schema

| Field | Type | Required | Default | Description |
|-------|------|----------|---------|-------------|
| `username` | `string` | Yes | — | LinkedIn username slug, `/in/...` URL, or member URN (`ACoAA...` / `urn:li:...`) |
| `includeEmail` | `boolean` | No | `false` | Include email only when consented or returned by authorized OAuth scope |
| `dataSource` | `string` | No | `"auto"` | `"auto"`, `"authorized_html"`, `"linkedin_oauth"`, or `"fixture"` |
| `sourceHtml` | `string` | No | `null` | Authorized HTML containing Schema.org JSON-LD or OpenGraph profile metadata |
| `consentedEmail` | `string` | No | `null` | Explicitly consented email address (ignored unless `includeEmail=true`) |
| `allowFixtureFallback` | `boolean` | No | `false` | Allow `"auto"` mode to fall back to `fixtures/profile.html` for offline demos |
| `linkedinAccessToken` | `string` | No | `null` | Secret OAuth 2.0 Bearer token (or set `LINKEDIN_ACCESS_TOKEN` env var) |

## Local Setup & Testing

```powershell
cd actor01-profile
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt

# Run unit & integration tests
pytest

# Validate Apify schemas
apify validate-schema

# Run Actor locally with INPUT.json
apify run
```

## Deployment (After Approval & Live Source Integration)

```powershell
apify login
apify push
```
