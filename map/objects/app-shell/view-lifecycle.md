---
type: object
cluster: app-shell
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/view-manager.js
---

# View lifecycle (ViewManager/preloader)

Mounts one active view into `#app`, cleans up previous view, and supports cached/lazy loading.

## Why this shape

Views are plain DOM elements; a tiny manager avoids framework lifecycle complexity while still preventing leaks via `cleanup()`.

## Shape

- `ViewManager.setView()` calls previous `cleanup()`, swaps DOM, scrolls top.
- `routes.js` uses `ViewPreloader` cached modules for some views.

Citations: `src/core/view-manager.js:1`, `src/router/routes.js:20`, `src/router/routes.js:35`

## Connected to

- **owns:** active view mount/unmount
- **owned-by:** `bootstrap-main.md`
- **joins:** `router-and-routes.md`
- **looks-like-but-is-not:** router (decides which view) or component state

## If you change this

- **Hits:** memory/cleanup behavior, view transition side effects
- **Does not hit:** transaction persistence/sync logic

## Surfaces

| Surface          | Role   |
| ---------------- | ------ |
| `#app` container | writes |

## See

- Source: `src/core/view-manager.js`
- Source: `src/core/view-preloader.js`
