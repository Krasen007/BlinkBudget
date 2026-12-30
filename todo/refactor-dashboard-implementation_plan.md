# Implementation Plan: Refactor `DashboardView.js`

## Goal

Bring [DashboardView.js](file:///f:/AI/repos/BlinkBudget/src/views/DashboardView.js) (currently **1,623 lines**; `todo/todo.md` cites an older count of 1,609) well under the repository's 500-line limit **without changing user-visible behavior**, **without adding dependencies**, and **without over-fragmenting** into tiny single-function files.

Matches the repository's existing view-decomposition precedent in `src/views/financial-planning/` (sibling folder holding cohesive modules imported by the top-level view).

## Calibration ("Right Amount?")

Rather than splitting into 10–12 micro-files, this plan uses **6 cohesive helper modules** under `src/views/dashboard/` plus a slim **`DashboardView.js` orchestrator** (~250 lines). Every file owns one clear mental model, stays between ~90 and ~310 lines (38–82% headroom below the 500-line cap), and keeps zero circular dependencies.

| File                                                                           | Est. Lines | Responsibility                                                                                                                                                                                                             | State / Side Effects                                                                    |
| ------------------------------------------------------------------------------ | ---------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [DashboardView.js](file:///f:/AI/repos/BlinkBudget/src/views/DashboardView.js) |   ~240–280 | Orchestrates header, filters, data calculation, sections, `TransactionList` wiring, scroll-to-highlight, window listeners, `container.cleanup()`, and preload scheduling                                                   | Event listeners & cleanup lifecycle                                                     |
| `src/views/dashboard/dashboard-preloads.js`                                    |   ~130–150 | Background reports/planning preloaders, idle scheduling, session preload flags, and auth-switch cache invalidation                                                                                                         | Module-level preload flags + `analyticsCache` + dynamic import of `PlanningDataManager` |
| `src/views/dashboard/dashboard-filters.js`                                     |   ~270–310 | Calendar-month helpers, filter state object, `sessionStorage` persistence, Reports drill-in hydration, account `<select>` option sync, filter status message, and return-to-Reports context builder                        | `sessionStorage` + `NavigationState`                                                    |
| `src/views/dashboard/dashboard-calculations.js`                                |   ~160–190 | Pure transaction filtering, sorting, all-time/filtered balance aggregation, period-spent calculation, and selected-transaction net sum helper                                                                              | **None (pure)**                                                                         |
| `src/views/dashboard/dashboard-selection.js`                                   |   ~180–210 | Multi-select state, in-place selection DOM updates, bulk-actions toolbar builder, bulk edit & delete handlers (with lazy undo import)                                                                                      | Selection `Set` + dialogs + `TransactionService.remove`                                 |
| `src/views/dashboard/dashboard-sections.js`                                    |   ~250–290 | Stateless DOM builders: header/title updater, stats cards pair, quick presets wrapper (`{ el, destroy }`), `+ Add Transaction` button (with fallback), Clear Filter + Reports status banner, `CategoryHistoryCard` wrapper | DOM creation only (behavior injected via callbacks)                                     |
| `src/views/dashboard/dashboard-anomalies.js`                                   |    ~85–105 | Dismissed anomaly ID persistence (`localStorage` legacy + per-ID keys + `sessionStorage` fallback) and anomaly highlight ID lookup                                                                                         | `localStorage` / `sessionStorage` + `AnomalyService`                                    |

**Total:** ~1,315–1,535 lines across 7 focused files (down from 1,623 by removing duplicated sum calculation, duplicated comment block, and scattered `sessionStorage` boilerplate).

## Dependency Graph

Strict one-way DAG — no circular imports and no changes to `src/router/routes.js`:

```mermaid
flowchart TD
  DashboardView["src/views/DashboardView.js"]
  Preloads["dashboard/dashboard-preloads.js"]
  Filters["dashboard/dashboard-filters.js"]
  Calcs["dashboard/dashboard-calculations.js"]
  Anomalies["dashboard/dashboard-anomalies.js"]
  Selection["dashboard/dashboard-selection.js"]
  Sections["dashboard/dashboard-sections.js"]

  DashboardView --> Preloads
  DashboardView --> Filters
  DashboardView --> Calcs
  DashboardView --> Anomalies
  DashboardView --> Selection
  DashboardView --> Sections

  Calcs --> Filters
  Selection --> Calcs
```

> [!NOTE]
> All relative imports to `src/core/`, `src/components/`, and `src/utils/` inside `src/views/dashboard/*.js` step up two levels (`../../`), including the two dynamic imports: `../../core/financial-planning/PlanningDataManager.js` and `../../utils/transaction-undo.js`.

## Source-to-Module Mapping

Current sections in [DashboardView.js](file:///f:/AI/repos/BlinkBudget/src/views/DashboardView.js) map 1:1 with nothing dropped:

- **Lines 38–46, 71–168, 1498–1557** → `dashboard-preloads.js`
  - Exports: `FINANCIAL_PLANNING_CACHE_KEY`, `scheduleDashboardPreloads`, `resetDashboardPreloadsAndCache` (keeps `preloadReportsData`, `preloadFinancialPlanningData`, `schedulePreload` private).
- **Lines 48–69, 234–318, 507–658, 910–935, 1054–1199, 1344–1422** → `dashboard-filters.js`
  - Exports: `getCalendarMonth`, `createMonthFilter`, `normalizeMonthFilter`, `createDashboardFilterState`, `syncAccountSelectOptions`.
  - `createDashboardFilterState()` returns a plain object with getters/methods (no classes, matching repo standards): `getSnapshot()`, `hasActiveFilters()`, `isAccountTypeActive()`, `setAccount(value)`, `setDate(date)`, `setCategory(category)`, `setTag(tag)`, `setMonth(monthIso, { toggle })`, `normalizeStaleAccount(accounts, selectEl)`, `clearAll()`, `clearReportsFilters()`, `clearListFilters()`, `getFilterStatusMessage()`, `saveReportsReturnContext()`.
  - Reuses existing `isAccountTypeFilter` from `src/utils/account-filter-utils.js` (replacing the inline `startsWith('type:')` check at lines 1219–1222).
- **Lines 670–899, 413–428 & 1437–1453** → `dashboard-calculations.js`
  - Exports: `computeDashboardData(allTransactions, accounts, filters, now = new Date())`, `calculateSelectedNetAmount(transactions, selectedIds)`.
  - Deduplicates the selected-transaction net sum reducer currently copy-pasted in `updateSelectionUI` and bulk toolbar creation.
  - Keeps `resolveAccountIdsForFilter` + local `matchesAccountFilter` per render (faster than calling `transactionMatchesAccountFilter` per transaction, which re-resolves the `Set`).
- **Lines 320–380, 1299–1318, 1564–1569** → `dashboard-anomalies.js`
  - Exports: `loadDismissedAnomalyIds()`, `saveDismissedAnomalyId(id)`, `getAnomalyHighlightIds(allTransactions)`.
- **Lines 381–505, 1425–1483** → `dashboard-selection.js`
  - Exports: `createBulkSelectionController({ content, getVisibleTransactions, onAccountMoved, onRender })`.
  - Passes moved wallet IDs back via `onAccountMoved(appliedAccountId)` so `dashboard-selection.js` never touches `filterState` or `accountSelect` directly.
- **Lines 170–232, 900–1286** → `dashboard-sections.js`
  - Exports:
    - `createDashboardHeader({ onAccountChange })` → `{ header, accountSelect, updateTitle }` (keeps `/* global __APP_VERSION__ */` and `currentUser || AuthService.user` closure).
    - `buildStatsSection({ hasActiveFilters, filteredAvailableBalance, totalAvailableBalance, spentLabel, totalExpense, currentDateRangeFilter, currentCategoryFilter, currentTagFilter, currentMonthFilter, onReset, onMonthChange })`
    - `buildQuickPresetsSection({ onSelectAmount })` → `{ element, destroy }`
    - `buildAddTransactionButton({ onClick, currentAccountFilter })` (preserves fallback disabled button and `console.warn`).
    - `buildReportsFilterBanner({ message, onClear, onReturnToReports })` → `DocumentFragment` or array `[clearBtn, statusEl]`.
    - `buildCategoryHistorySection({ allTransactions, matchesAccountFilter, filters, onMonthSelect })` (removes the duplicated comment block at lines 1207–1218).
- **Lines 1288–1423, 1485–1496, 1559–1623** → stays in `DashboardView.js`
  - Calls the helpers above, wires `TransactionList`, registers `destroyQuickPresets` in `content._cleanupFunctions`, runs the `requestAnimationFrame` highlight scroll, attaches/removes `storage-updated`, `auth-state-changed`, and `anomaly-dismissed` listeners.

## Preservation Invariants (Must Not Change)

1. **Public API & DOM contract:** `DashboardView(params = {})` remains a named export at [DashboardView.js](file:///f:/AI/repos/BlinkBudget/src/views/DashboardView.js) returning `container` with `.cleanup()`. All element IDs (`account-filter-select`, `dashboard-content`), classes, and DOM hierarchy stay identical (required by CSS, PurgeCSS, and `tests/system/css-architecture.test.js`).
2. **Auth-switch cache invalidation order:** `resetDashboardPreloadsAndCache()` must capture `analyticsCache.getMatchingKeys(FINANCIAL_PLANNING_CACHE_KEY)`, call `analyticsCache.invalidateSync(FINANCIAL_PLANNING_CACHE_KEY)` **synchronously**, then call `analyticsCache.invalidate(FINANCIAL_PLANNING_CACHE_KEY, keys).catch(...)` (enforced by [dashboard-greeting.test.js](file:///f:/AI/repos/BlinkBudget/tests/views/dashboard-greeting.test.js)).
3. **Stale account filter normalization:** Runs on initial load (before setting `accountSelect.value`) and inside every `syncAccountSelectOptions()` call (on `STORAGE_KEYS.ACCOUNTS` updates and filter resets).
4. **Reports drill-in hydration order:** Runs before initial `updateTitle()` and before initial `<select>` population. Monthly category/tag/account-type drills convert to `month` filter (clearing `dateRange`); other drills store `dateRange` (clearing `month`).
5. **Asymmetric filter clearing (preserve verbatim):**
   - `clearAll()` (Stats Reset): clears `account`, `date`, `category`, `tag`, `month`, `dateRange`, `type`; leaves `dashboardFilter` as-is (same as current lines 910–935).
   - `clearReportsFilters()` (Clear Filter button): clears `category`, `tag`, `month`, `dateRange`, `type`, `dashboardFilter`, and only clears `account` when `isAccountTypeFilter(account)` is true; leaves `date` as-is (same as current lines 1054–1082).
   - `clearListFilters()` (`TransactionList.onFilterClear`): clears `account`, `date`, `category`, `tag`, `month`, `type`; leaves `dateRange` and `dashboardFilter` as-is (same as current lines 1408–1422).
6. **Calculation & timezone semantics (preserve verbatim):**
   - `allTimeIncome` / `allTimeExpense` continue reading `validTransactionsForStats` (post-filter, non-ghost) exactly as lines 765–809 do today.
   - Month matching uses UTC month/year when `month` filter is set and local `now.getMonth()` / `now.getFullYear()` when unset.
7. **Anomaly dismissal storage format:** Union read across `localStorage` legacy array, `localStorage` per-key `${DISMISSED_ANOMALIES_KEY}:${id}`, and `sessionStorage` legacy array; write sets per-key `'1'` and removes `sessionStorage` key with combined-array fallback on write failure.
8. **Input handling & code standards:** Functional components only, `textContent` for untrusted data, no inline static styles, no empty `.catch()`.

## Execution Steps

Each step leaves the app working and keeps diffs easy to review:

1. **Extract pure/leaf modules (no behavior change):**
   - Create `dashboard-preloads.js` and `dashboard-anomalies.js`.
   - Create `dashboard-filters.js` (including calendar-month helpers and `syncAccountSelectOptions`).
   - Create `dashboard-calculations.js` (including `calculateSelectedNetAmount`).
2. **Extract UI/interaction modules:**
   - Create `dashboard-selection.js`.
   - Create `dashboard-sections.js`.
3. **Slim down [DashboardView.js](file:///f:/AI/repos/BlinkBudget/src/views/DashboardView.js):**
   - Wire all 6 modules into `DashboardView`, remove moved code, verify every file is well under 500 lines.
   - Verify no circular imports and no dead code/unused imports.
4. **Add focused unit tests for newly isolated pure/storage logic:**
   - `tests/views/dashboard-calculations.test.js` — filtering, ghost exclusion, transfer accounting, period spent, `calculateSelectedNetAmount`.
   - `tests/views/dashboard-anomalies.test.js` — legacy array + per-id key + `sessionStorage` fallback merge and write-failure fallback.
   - `tests/views/dashboard-filters.test.js` — month normalization, tag `include → exclude → clear` cycle, stale account fallback, Reports drill-in hydration, `getFilterStatusMessage`.
5. **Update system map citation:**
   - Update [transaction-list-and-filters.md](file:///f:/AI/repos/BlinkBudget/map/objects/transactions/transaction-list-and-filters.md) to replace the stale "1608 lines" description and reference `src/views/dashboard/*.js`.
   - Leave [todo.md](file:///f:/AI/repos/BlinkBudget/todo/todo.md) note as a decision for after completion (since `ReportsView.js` remains open).
6. **Verify thoroughly** (see below).

## Verification Plan

Targeted Vitest runs (do **not** run the full suite per repo guidelines):

```powershell
yarn test tests/views/dashboard-account-filter.test.js tests/views/dashboard-account-type-drill.test.js tests/views/dashboard-account-type-filter.test.js tests/views/dashboard-category-history.test.js tests/views/dashboard-greeting.test.js tests/views/dashboard-tag-filtering.test.js tests/views/dashboard-tag-graph.test.js tests/services/settings-quick-presets.test.js tests/system/css-architecture.test.js
```

Run the 3 new unit test files:

```powershell
yarn test tests/views/dashboard-calculations.test.js tests/views/dashboard-anomalies.test.js tests/views/dashboard-filters.test.js
```

Checks & production build:

```powershell
yarn run check
yarn run build
```

Line-count verification:

```powershell
Get-ChildItem src/views/DashboardView.js, src/views/dashboard/*.js | Select-Object Name, @{N='Lines';E={(Get-Content $_.FullName).Count}}
```

Manual sanity check (optional, quick smoke test via `yarn run dev`): open Dashboard, switch accounts, click date/category/label filters, navigate from Reports → Explore Accounts/Categories, enter multi-select mode and edit/delete, switch auth state / verify greeting & `cleanup()`.

> [!TIP]
> `css-architecture.test.js` already scans `src/` recursively via `collectFiles('src')`, and existing `vi.mock` / `vi.doMock` calls resolve by canonical file path — so tests should pass without altering any mock paths.

## Out-of-Scope Observations (Flagged for Later, Not Fixed Here)

During inspection of `DashboardView.js`, a few pre-existing quirks surfaced. Keeping them untouched keeps this refactor strictly behavior-preserving; consider addressing them in separate follow-up tasks:

1. **Balance calculation uses filtered list:** `allTimeIncome` / `allTimeExpense` (lines 765–809) iterates `validTransactionsForStats` (which is already filtered), making the `hasActiveFilters` branch (lines 812–835) compute the exact same balance from the same array.
2. **Inconsistent filter clearing:** `Clear Filter` does not clear `date`, `onReset` does not clear `dashboardFilter`, and `TransactionList.onFilterClear` does not clear `dateRange` or `dashboardFilter`.
3. **UTC vs local month matching:** `month` filter comparisons use `getUTCMonth()`/`getUTCFullYear()`, while the unset default branch uses local `now.getMonth()`/`now.getFullYear()`.
4. **`content._cleanupFunctions` accumulation on re-render:** When `showQuickPresets` is enabled, each `renderDashboard()` clears `content.innerHTML` and appends another `destroyQuickPresets` callback without invoking the previous one until `container.cleanup()` runs on view unmount.
5. **Sister violation:** `src/views/ReportsView.js` (currently **1,561 lines**) is the other 500-line violation listed in `todo/todo.md` — recommend tackling it as a separate plan after this refactor lands.
