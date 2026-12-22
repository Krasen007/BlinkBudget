---
type: object
cluster: planning-insights
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/analytics-engine.js
---

# Analytics and reports

Analytics engine/services compute summaries, trends, anomalies, and report data; Reports view renders charts/breakdowns.

## Why this shape

Insights are derived from transaction history; heavy calculations are isolated from view code and cached where useful.

## Shape

- `analytics-engine.js` facade over `core/analytics/*` services.
- Reports/insight utilities and chart configs in `utils/*reports*` and chart components.

Citations: `src/core/analytics-engine.js:1`, `src/views/ReportsView.js:1`, `src/core/analytics/FilteringService.js:1`

## Connected to

- **owns:** derived metrics and report datasets
- **owned-by:** transaction data
- **joins:** `../transactions/transaction-list-and-filters.md`, `planning-surface.md`
- **looks-like-but-is-not:** persisted source-of-truth data (derived)

## If you change this

- **Hits:** reports, insights cards, anomaly warnings, chart labels
- **Does not hit:** auth routing, storage key names (unless inputs change)

## Surfaces

| Surface                | Role |
| ---------------------- | ---- |
| Reports/Planning views | read |

## See

- Source: `src/core/analytics-engine.js`
- Source: `src/views/ReportsView.js`
