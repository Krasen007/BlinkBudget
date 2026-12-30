---
type: object
cluster: transactions
universe: live
status: verified
verified_on: 2026-12-30
verified_ref: master@2c9c1e9
entity: src/views/DashboardView.js
---

# Transaction list and filters (Dashboard)

Dashboard renders balances and transaction history with filtering, bulk actions, and drill-down interactions.

## Why this shape

Dashboard is the main review surface; it composes many transaction behaviors (filtering, undo, highlights, account/type drill-down).

## Shape

- Slim view orchestrator (~273 lines) composing six modules under `src/views/dashboard/`:
  - `dashboard-filters.js`: filter state, `sessionStorage` sync, Reports drill-in hydration, account `<select>` options, status message & return context.
  - `dashboard-calculations.js`: pure filtering, sorting, balance/spent aggregation.
  - `dashboard-selection.js`: multi-select state, in-place UI updates, bulk toolbar, edit/delete actions.
  - `dashboard-sections.js`: header/title, stats cards, quick presets, add button, Reports filter banner, category history strip.
  - `dashboard-anomalies.js`: dismissed anomaly persistence and highlight lookup.
  - `dashboard-preloads.js`: background reports/planning preloads and auth-switch cache invalidation.
- Integrates with TransactionService/analytics/utilities and reports-driven filter state.

Citations: `src/views/DashboardView.js:1`, `src/views/dashboard/dashboard-filters.js:1`, `src/views/dashboard/dashboard-calculations.js:1`, `src/views/dashboard/dashboard-selection.js:1`, `src/components/TransactionList.js:1`, `src/components/TransactionListItem.js:1`

## Connected to

- **owns:** transaction review/filter UI orchestration
- **owned-by:** route `dashboard`
- **joins:** `transaction-service.md`, `../planning-insights/analytics-and-reports.md`, `../accounts-categories/accounts.md`
- **looks-like-but-is-not:** ReportsView (separate reporting surface)

## If you change this

- **Hits:** list rendering, filters, bulk actions, balance labels
- **Does not hit:** auth bootstrap, Firebase init

## Surfaces

| Surface           | Role         |
| ----------------- | ------------ |
| User dashboard UI | reads/writes |

## See

- Source: `src/views/DashboardView.js`
- Source: `src/views/dashboard/`
- Source: `src/components/TransactionList.js`
