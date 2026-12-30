# BlinkBudget

Extremely fast personal expense tracker. Core promise: log a purchase in **3 clicks or fewer**.

**Design test for any new feature:** does it make the user more likely to log their next expense in 3 clicks? If yes, build it. If no, don't. If maybe, find a way to make it yes.

**Scope guard:** BlinkBudget is for individuals who want to understand their spending in seconds. Do not add collaboration, tax prep, multi-entity tracking, or brokerage-grade portfolio features. The existing savings goals and investments features stay; they are intentionally simple.

## Stack

- Vanilla JavaScript (ES6+ modules), Vite, PostCSS, Vitest
- Netlify (hosting), Firebase (auth + database)
- No UI framework. The only runtime dependencies are `firebase` and `chart.js`; do not add others without asking. Build/test tooling is fine.
- Local first: `localStorage` is the app's working store; signed-in users sync data with Firebase in the background, and the app remains usable offline.
- State: standard DOM events (`addEventListener` / `dispatchEvent`); custom window events include `amount-presets-changed`, `anomaly-dismissed`, `auth-state-changed`, `backup-operation`, `categories-updated`, `chartSegmentClick`, `date-format-changed`, `forecast-invalidate`, `keyboardchange`, `mobile:orientationchange`, `storage-updated`, `sync-conflict`, `sync-error`, `sync-state`, and `toast` (grep `dispatchEvent`/`addEventListener` for the current list — it drifts).
- Routing: custom hash-based router in `src/router/`

## Layout

- `src/core/` services and utilities (e.g. `storage.js`, `sync-service.js`; some subdirs like `analytics/`, `Account/`)
- `src/components/` reusable UI, functional components returning DOM elements
- `src/views/` page-level components
- `src/styles/` CSS (PostCSS)
- `src/utils/` utility functions
- `src/router/` router
- `src/main.js` entry point; `src/pwa.js` PWA/service worker setup
- `tests/` Vitest suite mirroring the `src/` tree (e.g. `tests/core/`, `tests/services/`, `tests/views/`); no tests live inside `src/`
- Product requirements: `docs/prd.md`. Read it before changing user-facing flows.

## Commands

Dev environment is Windows (PowerShell). Prefer your built-in file read/search/edit tools over shelling out. If you must use the shell, use PowerShell (`Get-Content`, `-replace`), not `cat`/`sed`.

- `yarn run dev` start Vite at http://localhost:3000
- `yarn run build` production build to `/dist`
- `yarn test` or `yarn test <path>` enters Vitest watch mode; `yarn test run <path>` runs a targeted test once, e.g. `yarn test run tests/core/storage-singleton.test.js`. Do not run the whole suite.
- `yarn run fix` auto-fix JS, CSS, and formatting
- `yarn run check` run before every commit (lint, CSS lint, and formatting check)
