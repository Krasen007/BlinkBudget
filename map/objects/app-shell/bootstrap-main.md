---
type: object
cluster: app-shell
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/main.js
---

# App bootstrap (main.js)

Entry point that wires Firebase/auth/sync, router, view manager, mobile nav, privacy, and preloads views.

## Why this shape

Boot order matters: mobile utils and install service initialize before first render; auth state decides sync start and landing/dashboard routing.

## Shape

- Initializes `MobileUtils`, `InstallService`, `ViewManager`, `Router`, route guard, network status, cache invalidator, privacy, preloader.
- Owns auth callback that starts/stops `SyncService` and routes login/landing/dashboard.

Citations: `src/main.js:1`, `src/main.js:66`, `src/main.js:120`, `src/main.js:187`

## Connected to

- **owns:** initial app composition / startup sequence
- **owned-by:** `index.html` / Vite entry
- **joins:** `router-and-routes.md`, `../persistence-sync/auth-and-firebase.md`, `../persistence-sync/storage-and-sync.md`
- **looks-like-but-is-not:** `view-lifecycle.md` (ViewManager handles mounting; main.js composes)

## If you change this

- **Hits:** startup order, auth->sync wiring, initial route/mobile-nav behavior
- **Does not hit:** transaction math, chart calculations

## Surfaces

| Surface              | Role        |
| -------------------- | ----------- |
| Browser app load     | reads/wires |
| AuthService callback | reads       |

## See

- Source: `src/main.js`
