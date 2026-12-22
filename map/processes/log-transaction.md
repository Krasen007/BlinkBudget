---
type: process
status: verified
consumes:
  - ../objects/transactions/transaction-form-flow.md
  - ../objects/transactions/transaction-service.md
  - ../objects/persistence-sync/storage-and-sync.md
produces:
  - ../objects/transactions/transaction-list-and-filters.md
---

# log-transaction

The 3-click expense path: enter amount, pick category/type, persist, return to dashboard.

## Input → Movement → Output

Input: amount + category/type (optional note/tags/date/account). Movement: `AddView`/`TransactionForm` validate and build transaction data, `TransactionService.add()` assigns id/timestamps/user/account defaults and persists. Output: transaction saved to localStorage, sync pushed, dashboard shows/highlights it.

## Why this shape

This is the product's core promise; persistence is local-first so save succeeds before cloud sync.

## Steps

1. `AddView` renders sticky header/date + `TransactionForm`, tracks clicks, and on submit calls `TransactionService.add()` then navigates dashboard and marks highlight (`src/views/AddView.js:19-119`).
2. `TransactionForm` owns amount/category/type controls and submit wiring (functional DOM component; form-utils handle details) (`src/components/TransactionForm.js:1-120`).
3. `TransactionService.add()` normalizes account/timestamps/id, saves via `_persist()` which writes localStorage and triggers sync/update events (`src/core/transaction-service.js:108-171`, `src/core/transaction-service.js:58-106` as applicable).

## If you change this

- **Hits:** add/edit speed, validation, saved fields, dashboard highlight/filter behavior
- **Does not hit:** Firebase project config, Netlify headers

## Surfaces

| Surface                       | Role         |
| ----------------------------- | ------------ |
| Add/Edit form UI              | reads/writes |
| localStorage (`transactions`) | writes       |

## See

- Objects: [transaction-form-flow](../objects/transactions/transaction-form-flow.md), [transaction-service](../objects/transactions/transaction-service.md)
- Source: `src/views/AddView.js`
