---
type: object
cluster: transactions
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/types.js
---

# Transaction model

Documented persisted shapes for transactions, categories, accounts, settings.

## Why this shape

Local-first storage needs a stable, explicit shape across UI, analytics, sync, and migrations.

## Shape

- Transaction: `id, amount, category, type(expense|income|transfer|refund), accountId, toAccountId?, timestamp, note?, tags?`
- Category/Account/Settings typedefs also defined here.

Citations: `src/core/types.js:1`

## Connected to

- **owns:** canonical field names/types (doc-level)
- **owned-by:** product/data model conventions in `AGENTS.md`
- **joins:** `transaction-service.md`, `../accounts-categories/accounts.md`, `../accounts-categories/categories-and-tags.md`
- **looks-like-but-is-not:** runtime schema validator (typedefs only)

## If you change this

- **Hits:** form validation/submission, storage migrations, sync payloads, analytics/report filters
- **Does not hit:** visual tokens/CSS only

## Surfaces

| Surface                  | Role |
| ------------------------ | ---- |
| Core services/components | read |

## See

- Source: `src/core/types.js`
- Source: `AGENTS.md`
