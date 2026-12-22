---
type: object
cluster: transactions
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/transaction-service.js
---

# TransactionService

Owns transaction CRUD, localStorage persistence, migration/default-account assignment, and sync notifications.

## Why this shape

Transactions are the core product unit; one service centralizes read/write behavior and cache invalidation hooks.

## Shape

- Loads/sanitizes/migrates transactions from localStorage; keeps short in-memory cache.
- Adds/updates/removes/clears transactions; emits storage/sync-related events.

Citations: `src/core/transaction-service.js:1`, `src/core/transaction-service.js:35`, `src/core/transaction-service.js:108`

## Connected to

- **owns:** transaction persistence behavior
- **owned-by:** `../persistence-sync/storage-and-sync.md` ecosystem
- **joins:** `transaction-model.md`, `../accounts-categories/accounts.md`, `../planning-insights/analytics-and-reports.md`
- **looks-like-but-is-not:** `storage.js` bridge (legacy facade)

## If you change this

- **Hits:** add/edit/delete flows, dashboards/reports data, sync/conflict behavior
- **Does not hit:** route table, PWA manifest

## Surfaces

| Surface     | Role                   |
| ----------- | ---------------------- |
| Views/forms | read/write             |
| SyncService | read/write integration |

## See

- Source: `src/core/transaction-service.js`
- Source: `src/core/storage.js`
