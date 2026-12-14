# Actor 01 — Cost Report

## 1. Observed Run & Build Costs (Verified from Apify API)

| Item | Run / Build ID | Cost (USD) | Billing Model | Notes |
|---|---|---|---|---|
| **Competitor Benchmark (`apimaestro/linkedin-profile-detail`)** | `Y6hzd89MsikEKb7Ii` | **\$0.005000** | `PAY_PER_EVENT` (`apify-default-dataset-item`) | User charged \$0.005 flat per profile; developer covers compute (`platformUsageBillingModel: DEVELOPER`, Apify takes 20% margin) |
| **Our Cloud Build (`0.1.1`)** | `EtISZBMqnloz1uiQP` | **\$0.002262** | `ACTOR_COMPUTE_UNITS` (\$0.20/CU) | `0.011312 CU` one-time build cost |
| **Our Synthetic Run (256 MB, CLI)** | `rdBZDfU5B1PHuGX9c` | **\$0.000112** | Platform usage (`USER`) | `0.000250 CU` + KV/Dataset writes |
| **Our Synthetic Run (256 MB, Console)** | `0c5iBXP2jCEu06PyB` | **\$0.000103** | Platform usage (`USER`) | `3.191 s` |
| **Our 4 Negative Test Runs** | `eMZGHqy8VCf7IbBsp`, `ibhh3vYeR9airglL7`, `84AyKsuUNTm3WOIBk`, `jMVPbgfcdQ2k5Kmk2` | **\$0.000360** total | Platform usage (`USER`) | ~\$0.000083–\$0.000094 each |

## 2. Unit Economics Projection (Per 1,000 Profiles)

- **Apify container compute alone (no live data cost):** At `0.00025 CU/run` (`256 MB`), 1,000 individual runs cost **~\$0.05** in compute (or **~\$0.025** at `128 MB`), plus KV/Dataset write fees (~**\$0.06/1,000**).
- **Competitor reference price:** **\$5.00 / 1,000** profiles (`$0.005/profile`), where Apify takes 20% (`$1.00/1,000`), leaving **$4.00 / 1,000** gross for the developer to cover compute + proxies/upstream data.
- **Unresolved cost variable:** Under `ENGINEERING_STANDARDS.md` Section 5 (no paid third-party data APIs, no Bright Data, no customer cookies), live data acquisition is **`BLOCKED`**, so true live cost per 1,000 profiles cannot yet be measured.
