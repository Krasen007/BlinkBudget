---
type: object
cluster: accounts-categories
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/Account/account-service.js
---

# Accounts

Account records and account operations (default account, CRUD/validation, balance-related helpers).

## Why this shape

Transactions reference accounts; transfers and balance views depend on consistent account identity.

## Shape

- `account-service.js` manages account persistence and lookup.
- UI surfaces include account sections/cards and account filters in reports/dashboard.

Citations: `src/core/Account/account-service.js:1`, `src/core/Account/account-balance-predictor.js:1`, `src/utils/account-filter-utils.js:1`

## Connected to

- **owns:** account domain behavior
- **owned-by:** persistence layer / localStorage
- **joins:** `../transactions/transaction-model.md`, `../transactions/transaction-service.md`
- **looks-like-but-is-not:** categories (classification) or budgets (limits)

## If you change this

- **Hits:** transfers, balances, Explore Accounts, account selectors
- **Does not hit:** PWA/service worker behavior

## Surfaces

| Surface                 | Role       |
| ----------------------- | ---------- |
| Forms/dashboard/reports | read/write |

## See

- Source: `src/core/Account/account-service.js`
- Source: `src/components/AccountSection.js`
