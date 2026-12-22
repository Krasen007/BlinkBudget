# Audit report: full `src/` sweep (2026-12-22)

Playbook: `todo/code-quality-and-design-system-playbook.md`. Scope: all of `src/`
(~90 JS modules, ~50k lines, 21 stylesheets), `index.html`, `vite.config.js`,
`eslint.config.js`, `tests/` (spot checks). Rules R7/R16 skipped (no TS/React).
R17 not assessed (no specific session diff in scope).

## Summary

- Baseline: `yarn lint` clean (exit 0). Spot test `sync-merge-catorder` passes.
  Full suite and the vite-build token test not run (per AGENTS.md, no full suite).
- This codebase shows evidence of a prior remediation pass: the AnalyticsCache
  mutex self-deadlock and invalidate-ordering traps are already fixed and
  documented in comments; `no-empty-catch` / `no-raw-style-values` custom lint
  rules exist; `tests/system/design-tokens.test.js` guards token contracts and
  purge survival; justified `eslint-disable` comments follow the 5.6a pattern.
- Findings below are what remains **after** that pass.

## 🔴 High

### [R3-A] Dead responsive blocks shipped to production — `hero.css` custom media never resolve

- **File:** `src/styles/hero.css` (media blocks ~lines 365, 412, 450), imported by `src/views/LandingView.js:7`
- **Severity:** 🔴
- **Evidence:** `dist/assets/LandingView.D-KQI7Sa.css` contains the literal
  text `@media (--sm)`, `@media (--md)`, `@media (--lg)` — invalid media queries
  browsers discard. Every other stylesheet resolves them (`@media (width>=768px)`
  etc. in `index.*.css`).
- **Mechanism verified:** `@custom-media` definitions live only in
  `tokens.css`, which reaches the build through `main.css`'s `@import` chain.
  `hero.css` is the only stylesheet imported directly from JS outside that
  chain (`integrity-report.css` is the other JS-imported sheet and uses no
  custom media). postcss-custom-media resolves names per-file, finds no
  definitions, and passes `@media (--x)` through verbatim.
- **Impact:** on the landing page, mobile padding compaction, the 2-column
  capabilities grid, fluid type scaling, and footer layout never apply — the
  page renders at base (mobile) styling at all widths.
- **Recommended fix (untrusted):** add `@import './tokens.css';` at the top of
  `hero.css` (postcss-import inlines it; purge dedupes), or replace the three
  `@media (--…)` with literal ranges. Then re-grep `dist` for `@media (--`.

### [R5] `SyncService.init()` is never called — connection monitoring, visibility pause/resume, and conflict-resolution listener are all dead

- **File:** `src/core/sync-service.js` (`init` ~line 43, `setupConnectionMonitoring` ~664, `handleVisibilityChange` ~73, `handleConflictResolution` ~600); call site removed from `src/main.js`
- **Severity:** 🔴 (silent feature loss; introduced by commit `583b823` "try to restore google sign in as of 1.33 version", which deleted `SyncService.init()` before `AuthService.init`)
- **Mechanism verified:** `rg "SyncService\.init" src tests` → zero call sites.
  `init()` is the only caller of `setupConnectionMonitoring()` (online/offline
  listeners → `resumeSync`/`pauseSync`/`triggerBackgroundSync`) and the only
  registrar of the `visibilitychange` and `sync-conflict-resolution` listeners.
  `isOnline` is initialized once from `navigator.onLine` and never updated.
- **Impact:** on reconnect, no background-sync burst fires; realtime listeners
  are never paused while the tab is hidden; `triggerBackgroundSync`,
  `resumeSync`, `pauseSync`, `handleVisibilityChange`, `handleConflictResolution`
  are unreachable. Note: nothing in `src/` dispatches `sync-conflict-resolution`
  or consumes `connection-change`, so the conflict UI appears absent
  end-to-end — the whole feature may be dormant, not just unwired.
- **Action:** flagged for author confirmation — either restore the
  `SyncService.init()` call in `main.js` (before `AuthService.init`, as it was)
  or formally remove the dead feature. Do not auto-fix: this is a sync/data
  correctness decision.

## 🟡 Medium

### [Part 5 / 5.6d] `critical.css` and `tokens.css` disagree — token values flip after first paint

- **Files:** `src/styles/critical.css` (loaded via `<link>` in `index.html:51`) vs `src/styles/tokens.css` (via `main.css` preload promotion)
- **Severity:** 🟡
- **Drift (critical → tokens):**
  - `--container-max-width`: `480px` → `600px` (real difference; `#app` max-width jumps on load)
  - `--spacing-md`: `16px` → `0.75rem` (12px)
  - `--spacing-lg`: `24px` → `1rem` (16px)
  - `--spacing-sm`: `8px` → `0.5rem` (8px — same at default root, differs under user font scaling)
  - `--font-size-base`: `16px` → `1rem` (same caveat)
- **Verified identical:** all shared color tokens, `--line-height-normal`, safe-area insets, `--color-primary` (critical literal `hsl(250,84%,60%)` == tokens `var(--color-primary-500)`).
- **Impact:** every cold load renders early- paint elements at critical values, then snaps to tokens values — visible layout shift on `#app` width and any spacing consumed pre-promotion.
- **Recommended fix (untrusted):** decide the intended values (is 480px the intended app width, making tokens.css wrong? or vice versa?) and make critical.css match — this is a design decision, not a cleanup.

### [Part 5 / 5.4] Three `var(--token, fallback)` sites reference tokens that are defined nowhere

- **Files:** `src/components/AccountSection.js:51,55,414,431,435`
- **Severity:** 🟡
- **Undefined tokens:** `--color-overlay` (fallback `rgba(0,0,0,0.5)` always wins), `--z-index-modal` (fallback `1000` always wins), `--color-on-primary` (fallback `#fff` always wins). Verified: `rg -- "--<name>:" src/styles` → no declarations.
- **Why the guard missed it:** `tests/system/design-tokens.test.js` only checks `var(--token)` references **without** fallbacks; the comment calls fallbacks "intentional optional dependencies," but here the fallback is the only thing that ever resolves.
- **Recommended fix (untrusted):** either define the tokens in `tokens.css` (design decision — a z-index scale and overlay/on-primary colors are new tokens) or drop the `var()` wrapper and use the literal/JS constant directly. Report as "no token exists" per 5.5 step 5.

### [R1/R12] `GeneralSection.js` logout path lacks the sibling error handling

- **File:** `src/components/GeneralSection.js` ~line 116
- **Severity:** 🟡
- **Snippet:** `import('./ConfirmDialog.js').then(({ ConfirmDialog }) => { … onConfirm: async () => { await AuthService.logout(); Router.navigate('login'); } })` — no `.catch` on the import; `onConfirm` is async with no try/catch.
- **Mechanism verified:** sibling `AccountSection.js` wraps the identical pattern in `.catch(...)` + `showErrorToast` (lines ~265, ~643, ~739). Here a chunk-load failure is an unhandled rejection and the logout button silently does nothing; a `logout()` rejection skips navigation with no feedback.
- **Recommended fix (untrusted):** mirror the AccountSection pattern (`.catch` → error toast; try/catch inside `onConfirm`).

### [R1] `main.js:137` — backup-service dynamic import has no `.catch`

- **File:** `src/main.js:137`
- **Severity:** 🟡 (⚪-leaning; failure is console-silent only)
- **Mechanism verified:** `import('./core/backup-service.js').then(({ BackupService }) => BackupService.init())` — a failed chunk fetch yields an unhandled rejection and `BackupService.init()` never runs, with no log.
- **Recommended fix (untrusted):** append `.catch(error => console.warn('[Main] BackupService failed to load:', error))`.

### [R2-A shape] `try/catch` around un-awaited async call — benign today, misleading shape

- **File:** `src/core/sync-service.js:56-62`
- **Severity:** 🟡
- **Mechanism verified:** `handleConflictResolution` is `async` (line 600); the `try/catch` at line 57 can never catch its rejection. Harmless only because the callee's entire body is already wrapped in its own try/catch — but the outer guard reads as handling and doesn't. Compounds finding #2 (the whole path is dead anyway).
- **Recommended fix (untrusted):** drop the outer try/catch or convert to `.catch()`; resolve together with the `init()` decision.

### [R15] File-size limit (500 lines) exceeded by 34 files

- **Severity:** 🟡
- **Worst offenders:** `ReportsView.js` 1685, `DashboardView.js` 1608, `TimePeriodSelector.js` 1204, `ChartRenderer.js` 1125, `InvestmentsSection.js` 1047, `CustomCategoryManager.js` 1021, `data-integrity-service.js` 962, `ui.css` 894, `reports-charts.js` 888, `custom-category-service.js` 857.
- Full list: 34 files over limit (JS + CSS). Per playbook: report, don't bundle splits into cleanup.

### [Part 5] `no-raw-style-values` blind spots carry real violations

- **Severity:** 🟡
- **Rule coverage (verified in `eslint.config.js`):** only `el.style.prop = <literal>` and `setProperty`; skips `cssText` templates containing expressions (~98 sites), `Object.assign(el.style, …)` (~108 sites), `rgba()`/`rem`/named colors.
- **Concrete survivors found:**
  - `src/components/AccountSection.js:711` — `color: #fff` inside `cssText` template (raw hex, rule can't see it)
  - `src/components/CategoryCard.js:158` — `background: 'rgba(239, 68, 68, 0.1)'` (rgba not matched by regex)
  - `src/components/NetworkStatus.js:27` — `zIndex: '9999'` raw, while `Z_INDEX.PROGRESS_INDICATOR = 9999` exists in `constants.js`
  - `src/components/CustomCategoryManager.js` ~line 552 — cssText block with `z-index: 1000` and `rgba(0,0,0,0.5)` overlay (cf. undefined `--z-index-modal`/`--color-overlay` above)
  - `src/views/FinancialPlanningView.js:568` — `right.style.color = 'white'` raw named color
- **z-index sprawl:** CSS has raw `9999/10000/1001/999/100/10/2/1` across ~10 files; JS `Z_INDEX` has only 4 entries; no `--z-*` tokens exist. No named layer scale — a design-system gap to report, not fix unilaterally.
- **Recommended fix (untrusted):** close the rule's blind spots (5.3) or accept and document; convert the listed literals where an exact token/constant exists (`Z_INDEX.PROGRESS_INDICATOR`, `COLORS.*`); report "no token exists" for z-index layers and overlay color.

## ⚪ Low

### [R14/R18] Minor comment noise

- `src/core/custom-category-service.js:736` — `'#0891b2', // or another distinct color` reads like a leftover TODO on palette data.
- `src/core/sync-service.js` — 23 `console.log` calls in production sync paths (their convention; noisy but intentional-looking).

### [Part 6.3-C] `theme-color` meta near-miss

- `index.html:37` — `#0a0a0c` vs `--color-background` `hsl(240,10%,4%)` ≈ `#09090b`. Cosmetic mismatch on the hardcoded-survivor list.

## False positives / intentional (checked, not findings)

- **AnalyticsCache invalidate ordering / mutex deadlock** — already correct: `invalidateInBackground` captures keys before `invalidateSync`; the `_acquireLock` comment documents the fixed self-deadlock. Verified at `AnalyticsCache.js:43-53, 442-469` and `DashboardView.js:1551-1562`.
- **Empty `catch {}` blocks** (15 sites) — all carry justification comments (non-DOM test env, storage access); `local/no-empty-catch` lint rule is clean.
- **`src/core/types.js`** — zero imports, but it's a JSDoc typedef module referenced by `AGENTS.md`; intentional documentation.
- **`innerHTML` usage** — all interpolations of user data go through `escapeHtml` (verified `reports-ui.js`, `TrendBarChartCard.js`, `AccountDeletionSection.js`); static-markup uses are safe.
- **`safeJsonParse`** — single shared implementation in `security-utils.js`, reused everywhere. Good.
- **Category color hex literals** in `custom-category-service.js`/`constants.js` — data (user-selectable palette), not UI chrome; not token violations.

## Traceability

| Finding                     | Destination                                               |
| --------------------------- | --------------------------------------------------------- |
| R3-A dead media queries     | Scheduled — small fix, high visibility                    |
| R5 dead SyncService.init    | User Review Required (restore call vs remove feature)     |
| critical/tokens drift       | User Review Required (design decision on intended values) |
| Undefined var() tokens      | Scheduled pending token decision                          |
| GeneralSection logout       | Scheduled (mirror AccountSection)                         |
| main.js backup import       | Scheduled                                                 |
| R2-A sync-service shape     | Deferred — resolves with SyncService.init decision        |
| R15 file sizes              | Deferred — report only per playbook                       |
| Lint blind spots / z-index  | Deferred — needs design pass for token scale              |
| Comment noise / theme-color | Deferred — trivial                                        |

## Not audited / out of scope

- Full 119-file test suite not run (AGENTS.md: targeted tests only); `design-tokens.test.js` includes a vite build and was not executed.
- R17 scope-creep: no specific AI-session diff provided.
- R9 test-theater: spot-checked only; no `it.skip`/`xit`/empty tests found.
