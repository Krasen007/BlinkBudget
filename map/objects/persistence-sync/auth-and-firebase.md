---
type: object
cluster: persistence-sync
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/auth-service.js
---

# Auth and Firebase config

Auth/session handling and Firebase initialization/configuration, including local-mode fallback.

## Why this shape

Cloud features are optional; local mode must keep the app functional without Firebase config.

## Shape

- `firebase-config.js` initializes Firebase lazily and exposes auth/db helpers.
- `auth-service.js` manages auth state, guest hint/session, sign-in/out flows.
- `config/app.config.js` validates env/local mode.

Citations: `src/core/firebase-config.js:1`, `src/core/auth-service.js:1`, `config/app.config.js:1`

## Connected to

- **owns:** auth state + Firebase bootstrap
- **owned-by:** app bootstrap
- **joins:** `storage-and-sync.md`, `../app-shell/bootstrap-main.md`
- **looks-like-but-is-not:** router guard (consumes auth state)

## If you change this

- **Hits:** login/logout, local-mode behavior, sync startup
- **Does not hit:** transaction/category calculations

## Surfaces

| Surface                    | Role         |
| -------------------------- | ------------ |
| Firebase Auth / env config | reads/writes |

## See

- Source: `src/core/firebase-config.js`
- Source: `src/core/auth-service.js`
- Source: `config/app.config.js`
