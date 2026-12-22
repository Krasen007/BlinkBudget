---
type: object
cluster: persistence-sync
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/storage.js
---

# Storage bridge and sync

Local-first persistence in localStorage with Firebase-backed sync when authenticated.

## Why this shape

The app must remain usable offline; sync is additive. StorageService remains a compatibility bridge to domain services.

## Shape

- `storage.js`: legacy facade delegating to domain services.
- `sync-service.js`: push/pull/realtime sync, conflict handling, cloud status.
- Domain services persist to localStorage and trigger sync.

Citations: `src/core/storage.js:1`, `src/core/sync-service.js:1`, `src/core/transaction-service.js:56`

## Connected to

- **owns:** persistence/sync integration boundaries
- **owned-by:** app bootstrap/auth lifecycle
- **joins:** `auth-and-firebase.md`, `../transactions/transaction-service.md`, `backup-privacy-integrity.md`
- **looks-like-but-is-not:** Firestore rules (security policy, not runtime sync code)

## If you change this

- **Hits:** offline behavior, data durability, conflict UX, cloud sync timing
- **Does not hit:** CSS/layout

## Surfaces

| Surface                  | Role         |
| ------------------------ | ------------ |
| localStorage / Firestore | reads/writes |

## See

- Source: `src/core/storage.js`
- Source: `src/core/sync-service.js`
