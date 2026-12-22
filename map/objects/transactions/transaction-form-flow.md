---
type: object
cluster: transactions
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/components/TransactionForm.js
---

# Transaction form flow (Add/Edit)

Form component and helpers that implement the 3-click logging path (amount -> category/type selection -> save).

## Why this shape

The core product promise lives here: fast entry with mobile-friendly defaults and minimal friction.

## Shape

- `TransactionForm` builds amount/category/type/tag/date/note inputs and submits via form-utils.
- Used by Add/Edit views; integrates presets, category chips, transfer/refund behaviors.

Citations: `src/components/TransactionForm.js:1`, `src/views/AddView.js:1`, `src/views/EditView.js:1`

## Connected to

- **owns:** transaction entry/edit UI behavior
- **owned-by:** Add/Edit views
- **joins:** `transaction-service.md`, `../accounts-categories/categories-and-tags.md`, `../accounts-categories/accounts.md`
- **looks-like-but-is-not:** transaction persistence (service owns storage)

## If you change this

- **Hits:** 3-click flow, validation UX, quick presets/tags, edit/delete UX
- **Does not hit:** Firestore rules, forecast math

## Surfaces

| Surface                     | Role         |
| --------------------------- | ------------ |
| User input (mobile/desktop) | reads/writes |

## See

- Source: `src/components/TransactionForm.js`
- Source: `src/views/AddView.js`
- Source: `src/views/EditView.js`
