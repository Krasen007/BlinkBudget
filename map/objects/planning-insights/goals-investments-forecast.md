---
type: object
cluster: planning-insights
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/goal-planner.js
---

# Goals, investments, and forecast engines

Domain logic for savings goals, investments/portfolio summaries, and forecast projections.

## Why this shape

These are optional/simple planning aids; their calculations must stay explainable and separate from transaction capture.

## Shape

- Goals: `goal-planner.js`, `savings-goals-service.js`, goals UI.
- Investments: `investment-tracker.js`, investments UI.
- Forecast: `forecast-engine.js`, forecast UI/cards.

Citations: `src/core/goal-planner.js:1`, `src/core/investment-tracker.js:1`, `src/core/forecast-engine.js:1`

## Connected to

- **owns:** planning-domain calculations/state
- **owned-by:** StorageService/domain services + planning views
- **joins:** `planning-surface.md`, `../persistence-sync/storage-and-sync.md`
- **looks-like-but-is-not:** transaction ledger (source input, not same entity)

## If you change this

- **Hits:** planning projections/progress/portfolio numbers
- **Does not hit:** category chip logging flow

## Surfaces

| Surface           | Role       |
| ----------------- | ---------- |
| Planning sections | read/write |

## See

- Source: `src/core/goal-planner.js`
- Source: `src/core/investment-tracker.js`
- Source: `src/core/forecast-engine.js`
