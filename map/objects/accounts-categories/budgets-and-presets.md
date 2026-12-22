---
type: object
cluster: accounts-categories
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/budget-service.js
---

# Budgets and quick amount presets

Budget limits/progress and learned quick-amount presets that speed up entry.

## Why this shape

Both features support the core promise indirectly: presets reduce clicks; budgets make logged data actionable.

## Shape

- Budget domain/service/UI: `budget-service.js`, `budget-planner.js`, planning budget views/components.
- Presets: `amount-preset-service.js`, `QuickAmountPresets.js`, emitted `amount-presets-changed`.

Citations: `src/core/budget-service.js:1`, `src/core/amount-preset-service.js:1`, `src/components/QuickAmountPresets.js:1`

## Connected to

- **owns:** budget records and preset suggestions
- **owned-by:** local storage / domain services
- **joins:** `../transactions/transaction-form-flow.md`, `../planning-insights/planning-surface.md`
- **looks-like-but-is-not:** goals/investments (planning but different entities)

## If you change this

- **Hits:** add-flow speed, budget insights/progress UI
- **Does not hit:** router/auth

## Surfaces

| Surface                      | Role       |
| ---------------------------- | ---------- |
| Add form / planning sections | read/write |

## See

- Source: `src/core/budget-service.js`
- Source: `src/core/amount-preset-service.js`
