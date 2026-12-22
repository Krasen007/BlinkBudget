---
type: object
cluster: planning-insights
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/views/FinancialPlanningView.js
---

# Financial planning surface

Financial Planning view and section modules for overview, budgets, goals, investments, forecasts, insights.

## Why this shape

Planning features are intentionally simple but broad; a sectioned view keeps them grouped without becoming the app shell.

## Shape

- `FinancialPlanningView.js` orchestrates section rendering/navigation.
- Section modules under `src/views/financial-planning/` and cards under `src/components/financial-planning/`.

Citations: `src/views/FinancialPlanningView.js:1`, `src/views/financial-planning/OverviewSection.js:1`, `src/views/financial-planning/ForecastsSection.js:1`

## Connected to

- **owns:** planning UI composition
- **owned-by:** route `financial-planning`
- **joins:** `analytics-and-reports.md`, `../accounts-categories/budgets-and-presets.md`, `../persistence-sync/storage-and-sync.md`
- **looks-like-but-is-not:** Dashboard quick-entry flow

## If you change this

- **Hits:** planning sections/cards, forecast/goal/investment displays
- **Does not hit:** core add-expense 3-click path (unless shared components change)

## Surfaces

| Surface                 | Role         |
| ----------------------- | ------------ |
| Financial Planning page | reads/writes |

## See

- Source: `src/views/FinancialPlanningView.js`
- Source: `src/views/financial-planning/`
