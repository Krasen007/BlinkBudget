---
type: process
status: verified
consumes:
  - ../objects/app-shell/router-and-routes.md
  - ../objects/app-shell/view-lifecycle.md
produces:
  - ../objects/app-shell/view-lifecycle.md
---

# navigate-route

Hash changes resolve to a guarded route handler that mounts a view.

## Input → Movement → Output

Input: hash URL (`route?params`). Movement: `Router.handleRoute()` parses params, runs guard, resolves handler from `routes`. Output: `ViewManager.setView()` mounts view and updates mobile nav/state.

## Why this shape

A tiny hash router avoids framework routing while keeping links/bookmarks/PWA navigation deterministic.

## Steps

1. `Router` listens to `hashchange/load`, parses query params, and executes handler only if `beforeHook` allows (`src/core/router.js:13-67`).
2. `routeGuard` permits local mode/guest-allowed routes, redirects authed users away from landing/login, and protects app routes (`src/router/guard.js:9-58`).
3. Route handlers load/cached-import views, set navigation state, mount via `ViewManager`, update mobile nav (`src/router/routes.js:35-111`).

## If you change this

- **Hits:** deep links, protected-route behavior, view mount/cleanup, back/mobile-nav behavior
- **Does not hit:** localStorage schema, report calculations

## Surfaces

| Surface    | Role         |
| ---------- | ------------ |
| URL hash   | reads/writes |
| `#app` DOM | writes       |

## See

- Objects: [router-and-routes](../objects/app-shell/router-and-routes.md), [view-lifecycle](../objects/app-shell/view-lifecycle.md)
- Source: `src/core/router.js`
