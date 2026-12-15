# Actor Studio & Chrome MV3 Browser Agent — Local Release Guide

This workspace runs completely locally on loopback interfaces (`127.0.0.1`) with two independent acquisition pipelines converging at the versioned **Standardized Acquisition Data Contract (`v1.0.0`)** before entering the Common Data Processing Engine (`@linkedin-actors/core`, `@linkedin-actors/domains`).

## 1. Architecture Overview

- **Actor Studio & Mode A (`http://127.0.0.1:8787`)**: Direct Acquisition Service serving the light-theme SPA (`dist-studio/`), Actor catalog (20 Actors), Mode A adapters (`wikidata_company`, `nyc_open_data`, `owner_portfolio_profile`, `independent_publisher_feed`, `linkedin_community_management`), and offline JSON/HTML inputs.
- **Mode B Browser Acquisition Service (`http://127.0.0.1:8788`)**: Independent HTTP controller enforcing loopback-only access, origin allowlisting, per-session Studio CSRF/bearer authentication (`X-Studio-Token`), one-time pairing codes, SHA-256 hashed extension tokens, Pause/Resume/Cancel control, acknowledged chunk transfer (`/transfer`), backend-authoritative usage rights, and local controlled verification sandbox routes (`/controlled/...`).
- **Chrome MV3 Extension (`extension/` -> `dist-extension/`)**: User-controlled background browser agent bundling the shared **Universal Browser Extraction Engine** (`@linkedin-actors/browser-extractor`), requiring explicit user gesture for optional external site permissions (`optional_host_permissions`).

## 2. Build & Startup Commands

```powershell
# 1. Build Actor Studio assets (dist-studio/) and MV3 extension (dist-extension/)
npm run build:studio
npm run build:extension

# 2. Start both Mode A (:8787) and Mode B (:8788) together
npm run start:dual
```

Individual service commands (independent startup & shutdown):
- Mode A only: `npm run start:local`
- Mode B only: `npm run start:browser-service`

## 3. Chrome / Microsoft Edge Local Installation

1. Open `chrome://extensions/` (Chrome) or `edge://extensions/` (Microsoft Edge).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select:
   `dist-extension/` (full path: `<workspace>\dist-extension`).
4. Pin **Actor Studio Browser Agent** to the browser toolbar.
5. Open `http://127.0.0.1:8787/`.
6. Select any Actor, select **Browser Extension**, click **Pair extension**, open the extension popup -> **Connection settings**, paste the 6-character code, and click **Pair**.
7. Studio automatically synchronizes to **Extension connected** and hides the pairing banner.

## 4. Verification Commands

| Check | Command |
| --- | --- |
| Workspace TypeScript check | `npm run typecheck` |
| Unit & integration test suite | `npm run verify` |
| Build & verify 20 standalone Actors | `npm run build` && `npm run verify:standalone` |
| Actor Studio Chrome E2E (Mode A + 6 exports) | `npm run test:studio:browser` |
| Extension MV3 Chromium E2E (Mode B + Defect fixes) | `npm run test:extension:browser` |
| Full Phase 3 20-Actor & External E2E Matrix | `npm run verify:phase3` |

## 5. Authorization & Source Boundaries

- No credentials, cookies, CAPTCHA bypasses, or Web Store uploads are used or stored.
- Arbitrary external LinkedIn URLs (`https://www.linkedin.com/...`) remain blocked (`403 SOURCE_NOT_AUTHORIZED`) unless an explicit permitted source/license exists.
- Controlled sandbox targets (`controlled-aarav`, `controlled-priya`, `controlled-acme`, `900001`, `controlled engineer`) verify browser extraction mechanics and remain labeled explicitly as `Browser Extension Controlled Sandbox`.
- Open-license public sources on `www.wikidata.org` and `schema.org` are explicitly authorized under `permitted_external_public_page` policy.
