---
type: object
cluster: transactions
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/views/DashboardView.js
---

# Transaction list and filters (Dashboard)

Dashboard renders balances and transaction history with filtering, bulk actions, and drill-down interactions.

## Why this shape

Dashboard is the main review surface; it composes many transaction behaviors (filtering, undo, highlights, account/type drill-down).

## Shape

- Large view module (1608 lines) coordinating list rendering, filters, selection/bulk edit, and summary stats.
- Integrates with TransactionService/analytics/utilities and reports-driven filter state.

Citations: `src/views/DashboardView.js:1`, `src/components/TransactionList.js:1`, `src/components/TransactionListItem.js:1`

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
- Source: `src/components/TransactionList.js`
