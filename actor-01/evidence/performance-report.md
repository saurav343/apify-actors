# Actor 01 — Performance Report

All metrics below are directly observed from Apify Cloud run telemetry (`Y6hzd89MsikEKb7Ii` for competitor; `rdBZDfU5B1PHuGX9c`, `0c5iBXP2jCEu06PyB`, and negative runs for our Actor).

| Metric | Competitor (`Y6hzd89MsikEKb7Ii`) | Our Actor — Synthetic (`rdBZDfU5B1PHuGX9c`) | Our Actor — Negative Fail (`eMZGHqy8VCf7IbBsp`) |
|---|---|---|---|
| **Status** | `SUCCEEDED` | `SUCCEEDED` (synthetic only) | `FAILED` (expected fail-closed) |
| **Runtime / Duration** | `3.475 s` (`3,475 ms`) | `3.599 s` (`3,599 ms`) | `2.125 s` (`2,125 ms`) |
| **Upstream Request Time** | `1.950 s` (log: `10:15:45.400Z` -> `10:15:47.350Z`) | Local disk read (< `0.1 s`) | Immediate validation exit (< `0.25 s`) |
| **Allocated Memory** | `128 MB` | `256 MB` | `256 MB` |
| **Avg / Max Memory** | `41.87 MB` / `46.23 MB` | `28.08 MB` / `49.06 MB` | N/A |
| **CPU Avg / Max** | `20.80%` / `58.17%` | `26.49%` / `53.89%` | N/A |
| **Compute Units (CUs)** | `0.00012066 CU` | `0.00024993 CU` | ~`0.00015 CU` |
| **Network RX / TX** | `19,753 B` / `10,104 B` | `19,633 B` / `8,134 B` | Minimal |

## Key Engineering Observations

1. **Sample size limitation:** Only `n = 1` competitor run was recorded; P50/P95 latency and real-world success rate (`>= 99%` target) cannot be claimed from a single sample.
2. **Memory & cold start:** Our Python 3.12 container peaks at **49.06 MB** (`~3.6s` total including container pull/init), meaning our Actor can safely run at **128 MB** memory just like the competitor (cutting CU cost in half).
3. **Live latency unknown:** Actual end-to-end runtime once a permitted live acquisition source is integrated remains **unmeasured (`BLOCKED`)**.
