---
type: object
cluster: app-shell
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/router.js
---

# Router and route table

Hash-based router (`Router`) plus route map (`src/router/routes.js`) and auth/local-mode guard.

## Why this shape

Navigation is simple hash routing with lazy view loading; guard centralizes auth/local-mode access decisions.

## Shape

- `Router`: registers handlers, parses hash/query params, runs `before` hook.
- `routes`: maps route keys to view loaders/components and mobile-nav updates.
- `guard`: allows local mode, guest-allowed routes, protects authenticated routes.

Citations: `src/core/router.js:1`, `src/router/routes.js:1`, `src/router/guard.js:1`

## Connected to

- **owns:** route names/params and navigation gating
- **owned-by:** `bootstrap-main.md`
- **joins:** `view-lifecycle.md`, `../transactions/transaction-form-flow.md`
- **looks-like-but-is-not:** `ViewManager` (mounting) or Netlify redirects (hosting)

## If you change this

- **Hits:** deep links, nav buttons, guarded access, view loading
- **Does not hit:** Firestore schema, storage key formats

## Surfaces

| Surface            | Role         |
| ------------------ | ------------ |
| URL hash           | reads/writes |
| Mobile/desktop nav | writes       |

## See

- Source: `src/core/router.js`
- Source: `src/router/routes.js`
- Source: `src/router/guard.js`
