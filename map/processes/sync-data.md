---
type: process
status: verified
consumes:
  - ../objects/persistence-sync/auth-and-firebase.md
  - ../objects/persistence-sync/storage-and-sync.md
  - ../objects/transactions/transaction-service.md
produces:
  - ../objects/persistence-sync/storage-and-sync.md
---

# sync-data

Local changes push to Firestore; authenticated startup/visibility can pull/realtime-sync remote data.

## Input → Movement → Output

Input: localStorage data changes or authenticated user session. Movement: domain services call `SyncService.pushToCloud*`; bootstrap/auth starts realtime sync and preload pulls cloud data. Output: Firestore updated / local cache refreshed; UI observes sync/storage events.

## Why this shape

Offline-first means local write is primary; sync is best-effort with conflict handling and queued/serialized pushes.

## Steps

1. `SyncService` sanitizes payloads, tracks pending/debounced pushes, and exposes `pushToCloud`/safe push + pull/realtime methods (`src/core/sync-service.js:1-160`).
2. `main.js` starts realtime sync after auth and stops on logout/hidden handling via `SyncService` (`src/main.js:120-173`, `src/main.js:61-79`).
3. `ViewPreloader.preloadCloudData()` pulls cloud when user exists and preloads planning caches (`src/core/view-preloader.js:148-205`).

## If you change this

- **Hits:** data durability across devices, conflict behavior, startup freshness, background sync cost
- **Does not hit:** form layout/CSS

## Surfaces

| Surface      | Role         |
| ------------ | ------------ |
| localStorage | reads/writes |
| Firestore    | reads/writes |

## See

- Objects: [storage-and-sync](../objects/persistence-sync/storage-and-sync.md), [auth-and-firebase](../objects/persistence-sync/auth-and-firebase.md)
- Source: `src/core/sync-service.js`
