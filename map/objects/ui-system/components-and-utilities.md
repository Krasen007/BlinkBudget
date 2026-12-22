---
type: object
cluster: ui-system
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/components
---

# Shared components and utilities

Reusable DOM-component functions and utility helpers used by views.

## Why this shape

BlinkBudget uses functional DOM components (no framework). Shared helpers keep the 3-click flow consistent.

## Shape

- Components: `src/components/*.js` (forms, lists, cards, dialogs, nav).
- Utilities: `src/utils/*` for dates, formatting, form helpers, charts, security, toasts.

Citations: `src/components/TransactionForm.js:1`, `src/components/TransactionListItem.js:1`, `src/utils/security-utils.js:1`

## Connected to

- **owns:** reusable UI building blocks and generic helpers
- **owned-by:** views
- **joins:** `styles-and-tokens.md`, `../transactions/transaction-form-flow.md`
- **looks-like-but-is-not:** domain services in `src/core/`

## If you change this

- **Hits:** multiple screens using shared components/utils
- **Does not hit:** Firebase config/env validation

## Surfaces

| Surface | Role         |
| ------- | ------------ |
| Views   | read/compose |

## See

- Source: `src/components/`
- Source: `src/utils/`
