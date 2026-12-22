---
type: process
status: verified
consumes:
  - ../objects/app-shell/bootstrap-main.md
  - ../objects/persistence-sync/auth-and-firebase.md
  - ../objects/persistence-sync/storage-and-sync.md
produces:
  - ../objects/app-shell/view-lifecycle.md
---

# boot-startup

App load composes services, then routes by auth/local-mode state.

## Input → Movement → Output

Input: browser loads `index.html`/`src/main.js` with localStorage auth hint and env config. Movement: initialize mobile/install/privacy/cache services, register routes+guard, start auth listener which starts/stops sync and navigates landing/login/dashboard. Output: mounted view + optional realtime sync + preloaded views/data.

## Why this shape

Local mode and offline-first require the app to render without Firebase; auth callback is the single place that decides sync start/stop and protected navigation.

## Steps

1. `src/main.js` initializes `MobileUtils`, `InstallService`, `ViewManager`, routes, guard, network UI, cache/privacy, then `Router.init()` (`src/main.js:43-205`).
2. Auth callback sets/clears auth hint, starts `SyncService.startRealtimeSync()` on login, stops sync/removes nav on logout, and navigates to dashboard from login/landing (`src/main.js:120-185`).
3. `config/app.config.js` enables local mode when no Firebase env vars exist; `firebase-config.js` lazily initializes Firebase only when needed (`config/app.config.js:35-71`, `src/core/firebase-config.js:20-89`).

## If you change this

- **Hits:** initial route, mobile nav timing, sync startup/teardown, local-mode behavior
- **Does not hit:** transaction amount math, chart datasets

## Surfaces

| Surface                    | Role         |
| -------------------------- | ------------ |
| Browser startup            | runs         |
| Firebase Auth/localStorage | reads/writes |

## See

- Objects: [bootstrap-main](../objects/app-shell/bootstrap-main.md), [auth-and-firebase](../objects/persistence-sync/auth-and-firebase.md)
- Source: `src/main.js`
