# BlinkBudget Security Hardening — Implementation Plan

> [!NOTE]
> **Status: partially shipped — review each phase's status note before assuming work is pending.** Landed so far: Phase 0 release hygiene, the minimal Phase 1 identity gating, the Phase 3 `SessionResetCoordinator`, Phase 4 rules tightening & cloud deletion, the Phase 6 telemetry removal (companion plan entry G7), `scripts/verify-release.js` + CI checksum artifact, and the loud Snyk-skip warning. Still planned: Phase 2 namespace partitioning, Phase 5 XSS hardening, and the remaining Phase 6 release checks (deploy-preview smoke). All review decisions are finalized:
>
> - **Keep `localStorage`** (no IndexedDB migration or encryption layer in this plan).
> - **Do not modify existing Firestore transaction/document schemas**, legacy top-level collection rules, or `settings/{userId}` rules.
> - **No legacy unscoped `localStorage` migration prompt** (partition going forward).
> - **Logout:** preserve guest namespace (`g:<guestId>`) intact and clear active session state/DOM/memory/`sessionStorage`/Firestore SDK cache so zero previous user data remains visible.
> - **Cold start:** skip loading Firebase completely when not logged in; no splash screen for returning signed-in users (cloud calls remain strictly gated until Firebase confirms identity).
> - **Account deletion:** explicitly delete the user's Firestore documents under `users/{uid}` before deleting the Firebase Auth user.
> - **Remove telemetry analytics** (`firebase/analytics`, `window.gtag`, GA/GTM CSP origins, and `VITE_FIREBASE_MEASUREMENT_ID`); keep local spending analytics (`src/core/analytics/*`).

---

## Goal-to-Phase Matrix

| Goal                                                                                               | Phase       | Primary Files                                                                                                                                                                            | Verification Gate                                                                          |
| -------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Release/config triage (open redirect, runtime drift, inline `onload`, broken SW dialog)            | **Phase 0** | `netlify.toml`, `index.html`, `src/main.js`, `src/pwa.js`                                                                                                                                | `yarn run check`, targeted tests, `yarn run build`                                         |
| Confirmed Firebase identity before cloud access + skip Firebase when logged out + no splash screen | **Phase 1** | `auth-service.js`, `main.js`, `router/guard.js`, `sync-service.js`, `backup-service.js`, `view-preloader.js`, `FinancialPlanningView.js`                                                 | Zero Firebase init when logged out; zero cloud access pre-confirmation                     |
| Remove persisted UID (`last_known_uid`) from authorization decisions                               | **Phase 1** | `auth-service.js`, `transaction-service.js`, `budget-service.js`, `custom-category-service.js`, `account-deletion-service.js`                                                            | Tampering `last_known_uid`/`auth_hint` grants zero authz or cloud access                   |
| Partition local data (`localStorage`/`sessionStorage`) by authenticated UID or guest ID            | **Phase 2** | `constants.js`, new `storage-namespace.js`, domain services, `AnalyticsCache.js`, `NavigationState`, `DashboardView.js`, `recovery.js`                                                   | Cross-namespace isolation tests (User A, User B, guest, local-mode)                        |
| Make `userId` service/adapter-controlled, never input-controlled                                   | **Phase 2** | `transaction-service.js`, `budget-service.js`, `account-service.js`, `custom-category-service.js`, `sync-service.js`, `backup-service.js`                                                | Spoofed `userId`/`id`/`createdAt` rejected or overwritten on writes/restores               |
| Logout & account-switch isolation tests (no previous user data visible)                            | **Phase 3** | New `session-reset.js`, `sync-service.js`, `backup-service.js`, `firebase-config.js`, `storage.js`, new `tests/security/session-isolation.test.js`                                       | A → logout, A → B, A → guest, and in-flight race tests pass                                |
| Fix & test Firestore delete rules + cloud wipe on account deletion                                 | **Phase 4** | `firestore.rules`, `account-deletion-service.js`, `tests/security/firestore-delete-rules.test.js`                                                                                        | Explicit `users/{userId}` + allowlisted subcollections + explicit `delete` rules & tests   |
| XSS defense-in-depth & regression tests for every imported/rendered field                          | **Phase 5** | `security-utils.js`, `dom-factory.js`, `backup-service.js`, 18 `JSON.parse` sites, new `tests/security/xss-regression.test.js`                                                           | Zero executable markup, attribute breakout, unsafe color/URL, CSV formula, proto pollution |
| Service worker, CSP, remove telemetry analytics & release controls                                 | **Phase 6** | `vite.config.js`, `netlify.toml`, `firebase-config.js`, `ReportsView.js`, `config/app.config.js`, `config/validate-env.cjs`, `.github/workflows/ci.yml`, new `scripts/verify-release.js` | Post-build release gate passes; zero GA/GTM/`gtag`/`MEASUREMENT_ID` references             |

---

## Execution Order

```mermaid
flowchart TD
  P0["Phase 0: Immediate Triage & Hygiene"]
  P1["Phase 1: Lazy Auth, Confirmed Identity & No Persisted UID"]
  P2["Phase 2: Partitioned localStorage & Adapter-Controlled userId"]
  P3["Phase 3: Session Teardown & Logout/Switch Isolation Tests"]
  P4["Phase 4: Firestore Rules, Cloud Account Deletion & Static Tests"]
  P5["Phase 5: XSS Hardening & Full Regression Suite"]
  P6["Phase 6: SW, CSP, Remove Analytics & Release Controls"]

  P0 --> P1
  P0 --> P6
  P1 --> P2
  P2 --> P3
  P1 --> P4
  P2 --> P4
  P2 --> P5
  P3 --> P6
  P4 --> P6
  P5 --> P6
```

---

## Phase 0 — Immediate Triage & Release Hygiene

**Goal:** Fix low-effort, high-risk config issues immediately with zero impact on auth flows, `localStorage`, or Firestore.

> [!NOTE]
> **Shipped.** All five tasks landed: the wildcard `https://:splat` proxy is
> gone from `netlify.toml`, Node/Yarn versions align across `package.json`,
> `.nvmrc`, `ci.yml`, and `netlify.toml` (26 / 4.19.0), `index.html` uses the
> `data-async-main`/`data-async-fonts` promotion pattern with zero inline
> handlers, and the PWA update dialog uses DOM creation + `textContent`.
> The `android.keystore`/`assetlinks.json` check is operational and verified
> out-of-band.

### Tasks

1. **Fix wildcard proxy redirect in [netlify.toml](../netlify.toml#L94-L101):**
   - Check whether `/api/firebase/* -> https://:splat` (`force = true`, `status = 200`) is used anywhere in `src/`.
   - Remove it if unused; otherwise restrict it to explicit Firebase hostnames (never arbitrary `https://:splat`).
2. **Align build runtime versions:**
   - [netlify.toml](../netlify.toml#L5-L6) pins `NODE_VERSION = "22"` and `YARN_VERSION = "4.17.0"`, whereas [package.json](../package.json#L40-L41) requires `node >=26.0.0`, [package.json](../package.json#L95) pins `yarn@4.19.0`, and [ci.yml](../.github/workflows/ci.yml#L29) uses `node-version: 26`. Align `netlify.toml` (and `.nvmrc`) to match CI.
3. **Move inline `onload` out of [index.html](../index.html#L60-L68):**
   - Promote `/src/styles/main.css` from JS in [main.js](../src/main.js#L20-L30) (matching the existing `[data-async-fonts]` pattern) so the strict `script-src` CSP stops blocking it.
4. **Replace malformed `innerHTML` dialog in [pwa.js](../src/pwa.js#L29-L48):**
   - Replace the `// safe-anything:ignore` template (duplicate `.pwa-emoji`, stray `</div>`, `>>Later`/`>>Update Now` typos) with `createElement` + `textContent`.
5. **Operational check on `android.keystore` & `assetlinks.json`:**
   - `android.keystore` is untracked in git (good); ensure encrypted off-machine backup and verify [assetlinks.json](../public/.well-known/assetlinks.json) matches the production signing certificate fingerprint.

### Exit Criteria

- No wildcard `https://:splat` redirect remains.
- Node/Yarn versions match across `package.json`, `.nvmrc`, `ci.yml`, and `netlify.toml`.
- Zero inline event handlers in `index.html`.
- `yarn run check`, targeted tests, and `yarn run build` pass.

---

## Phase 1 — Lazy Firebase Init, Confirmed Identity & Non-Authoritative UID

> [!NOTE]
> **Minimal implementation landed (partial).** Implemented: `authState` machine,
> `getConfirmedUid()`, `sessionEpoch`, live-user ref in `auth-service.js`;
> confirmed-uid gating + epoch guards + defer-don't-drop warm-up pushes in
> `sync-service.js`; `getConfirmedUid()` in `backup-service.js`,
> `view-preloader.js`, `FinancialPlanningView.js`; redacted `last_*_error`
> payloads; `tests/security/auth-identity.test.js`.
> **Deferred:** lazy `AuthService.init()` / Firebase-skip (kept unconditional —
> lazy init orphans the post-login callback wiring in `main.js`), `last_known_uid`
> removal (kept as local warm-up read fallback; Phase 2 namespace partitioning
> replaces it), `guard.js` changes (existing semantics already correct),
> `account-deletion-service.js` (its `getUserId()` uses are local-only).

**Goal:** Skip loading Firebase entirely when not logged in, show no splash screen for returning users, require confirmed live Firebase identity before any cloud call, and remove persisted `last_known_uid` from authorization decisions.

### Current Defects Verified

- [main.js](../src/main.js#L126) unconditionally calls `AuthService.init(...)` on boot, which calls `checkFirebaseAvailability()` → `initializeFirebase()`, loading Firebase even for logged-out or guest visitors.
- [auth-service.js](../src/core/auth-service.js#L68) persists `LAST_UID_KEY = 'last_known_uid'` and retains it even when `onAuthStateChanged` emits `null` if `auth_hint` is set ([auth-service.js](../src/core/auth-service.js#L95-L98)).
- [auth-service.js](../src/core/auth-service.js#L394-L406) (`getUserId()`) returns `localStorage.getItem(LAST_UID_KEY)` when `this.user` is `null`.
- [auth-service.js](../src/core/auth-service.js#L88) (also `:169`, `:235`, `:311`) uses `Object.freeze({ ...user })`, stripping `Firebase.User` prototype methods (e.g. `getIdToken()`).
- [sync-service.js](../src/core/sync-service.js#L47), [backup-service.js](../src/core/backup-service.js#L129) (`:147`), [view-preloader.js](../src/core/view-preloader.js#L181), [FinancialPlanningView.js](../src/views/FinancialPlanningView.js#L503), and [account-deletion-service.js](../src/core/Account/account-deletion-service.js#L37) (`:149`) all call `AuthService.getUserId()`.
- [auth-service.js](../src/core/auth-service.js#L181-L189) (also `:245`, `:296`, `:328`, `:429`), [sync-service.js](../src/core/sync-service.js#L95), and [backup-service.js](../src/core/backup-service.js#L86) persist raw error messages/codes to `localStorage`.

### Implementation Steps

1. **Explicit auth state machine & confirmed identity helper in [auth-service.js](../src/core/auth-service.js):**
   - Track `authState`: `'unknown' | 'authenticated' | 'guest' | 'signed-out' | 'local-only'`.
   - Keep a private reference to the live Firebase `User` and expose a frozen plain profile snapshot (`uid`, `email`, `displayName`, `photoURL`, `metadata`) for UI.
   - Add `getConfirmedUid()`: returns the live UID **only** when `authState === 'authenticated'`, `getAuthInstance()?.currentUser` is non-null, and `currentUser.uid === this.user?.uid`. Otherwise returns `null`.
   - Add a **session epoch counter** (`sessionEpoch`, incremented on login, logout, or UID change) so async callbacks discard stale results.
   - Remove `LAST_UID_KEY` (`last_known_uid`) entirely and delete any leftover key on boot (`localStorage.removeItem('last_known_uid')`).
2. **Skip Firebase loading when not logged in; no splash screen when returning:**
   - In [main.js](../src/main.js):
     - If `config.localMode`, `AuthService.isGuestSession()`, or `!AuthService.hasAuthHint()` (no returning-session flag): **do not call `AuthService.init()` or `initializeFirebase()`** on boot. Initialize Firebase lazily only when the user opens `login` or explicitly triggers login/signup/Google sign-in/password reset.
     - If `AuthService.hasAuthHint()` is `true` (returning signed-in user): **render the route shell immediately with no splash screen** (do not block initial paint), and run `AuthService.init()` in the background.
     - Keep `auth_hint` strictly as a **non-authoritative lazy-load & shell cue**: while `authState === 'unknown'`, `getConfirmedUid()` returns `null` and **zero** cloud calls (`SyncService`, `BackupService`, `ViewPreloader.preloadCloudData`) run. Once `onAuthStateChanged` resolves:
       - If `user` is confirmed: mark `authState = 'authenticated'`, then start sync/backup.
       - If `user === null`: clear `auth_hint`, run `SessionResetCoordinator` (Phase 3), and redirect to `landing`.
   - Update [guard.js](../src/router/guard.js#L52) so `hasAuthHint()` never grants authorization for data/cloud access — it only allows rendering the non-cloud shell while `authState === 'unknown'` for returning users; once settled as `signed-out`, protected routes redirect immediately to `landing`.
3. **Gate every cloud call on confirmed identity + session epoch:**
   - Update [sync-service.js](../src/core/sync-service.js) (`pushToCloud`, `_executePush`, `pullFromCloud`, `startRealtimeSync`), [backup-service.js](../src/core/backup-service.js) (`createBackup`, `fetchBackup`), [view-preloader.js](../src/core/view-preloader.js#L181), [FinancialPlanningView.js](../src/views/FinancialPlanningView.js#L503), and [account-deletion-service.js](../src/core/Account/account-deletion-service.js#L37):
     - Require `AuthService.getConfirmedUid()` both when scheduling and immediately before executing async Firestore operations.
     - Abort silently if `sessionEpoch` changed while debounced, retrying, or awaiting network.
   - Preserve 3-click expense logging in local-only and guest modes with zero Firebase calls.
4. **Stop persisting raw auth/sync/backup error messages:**
   - Replace `last_auth_error`, `last_sync_error`, and `last_backup_error` raw message dumps with redacted metadata (`{ code, operation, timestamp }`) or an in-memory ring buffer.

### Exit Criteria

- Logged-out / guest / `localMode` boot never invokes `initializeFirebase()` or loads the Firebase SDK path.
- Returning user (`auth_hint = 'true'`) renders immediately with no splash screen, makes zero Firestore calls until `onAuthStateChanged` confirms a live `user`, and redirects to `landing` if `onAuthStateChanged` emits `null`.
- Setting `localStorage.last_known_uid = 'victim-uid'` yields `getConfirmedUid() === null`, zero local ownership grants, and zero Firestore calls.

---

## Phase 2 — Partitioned `localStorage` & Adapter-Controlled `userId`

**Goal:** Partition `localStorage`/`sessionStorage` by authenticated UID or guest ID going forward, and prevent callers/inputs/restores from controlling `userId`. **No legacy migration prompt, and no modifications to existing Firestore documents or schemas.**

### Current Defects Verified

- Global unscoped keys in [constants.js](../src/utils/constants.js#L314-L331) (`STORAGE_KEYS`), plus `amount_presets` ([amount-preset-service.js](../src/core/amount-preset-service.js#L12)), `blinkbudget_click_tracking` ([click-tracking-service.js](../src/core/click-tracking-service.js#L133)), `blinkbudget_analytics_*` ([AnalyticsCache.js](../src/core/analytics/AnalyticsCache.js#L12)), `*_lastLocalUpdate`, `categories_initialized_${currentUserId}` ([custom-category-service.js](../src/core/custom-category-service.js#L207) — writes `categories_initialized_null` when logged out!), `category_usage`, `trend_data`, `blinkbudget_budget_dismissed_suggestions`, `blinkbudget_privacy_settings`, `blinkbudget_last_cleanup`, `cleanup_backup_*`, and all `sessionStorage` keys (`NavigationState.STATE_KEYS`, `DashboardView` filters, `DISMISSED_ANOMALIES_KEY`, `highlightTransactionId`).
- Dual singleton instances break isolation: [storage.js](../src/core/storage.js#L49) (`_investmentTracker`) vs [investment-tracker.js](../src/core/investment-tracker.js#L487) (`investmentTracker`), and [storage.js](../src/core/storage.js#L138) (`_goalPlanner`) vs [goal-planner.js](../src/core/goal-planner.js#L656) (`goalPlanner`).
- Input-controlled `userId` leaks on local writes:
  - [transaction-service.js](../src/core/transaction-service.js#L111-L118): `...transaction` spreads _after_ `id`, `createdAt`, `updatedAt`, and `userId`.
  - [transaction-service.js](../src/core/transaction-service.js#L173-L185): `update()` has no ownership check and spreads `...updates` _after_ existing `userId`/`id`/`createdAt`.
  - [budget-service.js](../src/core/budget-service.js#L43-L59): `save()` spreads `...budgetData` _after_ `userId`/`id`/`createdAt` on both insert and update.
  - [account-service.js](../src/core/Account/account-service.js#L113-L131): mutates input `account.userId`; if logged out/null, caller's `account.userId` passes straight through `...account`.
  - [sync-service.js](../src/core/sync-service.js#L46) (`_executePush`, `pullFromCloud`, `startRealtimeSync`) accepts `userId` as a caller argument instead of deriving it inside the adapter.
- Cross-user blending: [custom-category-service.js](../src/core/custom-category-service.js#L35), [transaction-service.js](../src/core/transaction-service.js#L157), and [budget-service.js](../src/core/budget-service.js#L27) treat missing `userId` (`!item.userId`) as belonging to whoever is currently signed in.

### Implementation Steps

1. **Create a central namespace resolver (`src/core/storage-namespace.js`):**
   - Active namespace:
     - Confirmed Firebase user: `u:<firebaseUid>`
     - Guest session: `g:<guestId>` (stable random ID stored for the guest profile, never reused as an auth UID)
     - Local-only mode (`config.localMode`): `local:default`
     - Signed-out / unresolved (non-guest, non-local): `null` (fail closed — reads return empty defaults, writes no-op/throw).
   - Provide `scopedKey(baseKey, namespace)` for `localStorage` and `sessionStorage`.
2. **Route all `localStorage`/`sessionStorage` reads & writes through the active namespace:**
   - Update `TransactionService`, `AccountService`, `CustomCategoryService`, `SettingsService`, `BudgetService`, `GoalPlanner`, `InvestmentTracker`, `AmountPresetService`, `ClickTracker`, `category-usage-service`, `TrendService`, `AnalyticsCache`, `NavigationState`, `DashboardView`, `BudgetsSection`, `SyncService` (`*_lastLocalUpdate` markers), `PrivacyService`, `data-integrity-service`, and `PlanningDataManager`.
   - Consolidate the duplicate `GoalPlanner` / `InvestmentTracker` instances in [storage.js](../src/core/storage.js#L49) (`:138`) to a single instance per domain.
   - Give each namespace its own category array in `CustomCategoryService` (removes cross-user blending and `categories_initialized_null`).
   - Update [public/recovery.js](../public/recovery.js#L1-L19) to inspect namespaced keys grouped by namespace (and still surface any existing unscoped keys read-only without mixing accounts).
3. **Make `userId` strictly service/adapter-controlled (without changing Firestore document schemas):**
   - Add per-entity field allowlists (`pickAllowedFields`) in `TransactionService`, `AccountService`, `BudgetService`, `CustomCategoryService`, and `BackupService._applyRestoredData` so caller-supplied `userId`, `id`, and `createdAt` can never overwrite service-assigned values.
   - Stamp immutable ownership/audit fields **last** on new writes (`{ ...allowlisted, id, userId: activeOwnerId, createdAt, updatedAt }`) for services that already carry `userId` (`TransactionService`, `AccountService`, `BudgetService`, `CustomCategoryService`). Do **not** add `userId` to `GoalPlanner`/`InvestmentTracker` documents in Firestore.
   - Add an ownership check to `TransactionService.update()` (matching `get()`/`remove()`), and reject attempts to change `id`, `userId`, or `createdAt` on existing records.
   - Refactor [sync-service.js](../src/core/sync-service.js) and [backup-service.js](../src/core/backup-service.js) so adapters derive `uid` directly from `AuthService.getConfirmedUid()` rather than trusting a caller-supplied `userId` argument.

### Exit Criteria

- Data written under `u:alice` is invisible to `u:bob`, `g:<guestId>`, and `null`.
- Guest data under `g:<guestId>` remains completely isolated from `u:alice` and `u:bob`.
- Passing `{ userId: 'victim', id: 'forged', createdAt: '1999-01-01' }` to `add`, `update`, `save`, `saveAccount`, or `_applyRestoredData` cannot spoof ownership or overwrite protected fields.
- Zero changes to existing Firestore document paths or shapes.

---

## Phase 3 — Session Teardown Coordinator & Logout/Account-Switch Tests

> [!NOTE]
> **Minimal implementation landed (partial).** Implemented:
> `SessionResetCoordinator` (`src/core/session-reset.js`) wired into
> `AuthService.logout()`, `AuthService.startGuestSession()` (now also signs
> out a live Firebase user), the `main.js` auth callback (signed-out branch
> plus UID A→B detection via `activeSessionUid`), and the LoginView guest
> button; `SyncService.stopAndReset()`; `BackupService.teardown()` (init is
> now idempotent); memory-only `resetMemory()` on `GoalPlanner` /
> `InvestmentTracker` (+ `StorageService`'s private instances) and
> `AccountService.clearCache()`; `resetFirestoreCache()` in
> `firebase-config.js`; `AnalyticsCache` generation guard so in-flight
> persistent writes can't resurrect cleared entries; toast-container DOM
> removal (fade-out alone left text in the DOM). Tests:
> `tests/security/session-isolation.test.js` (9 tests).
> **Deferred:** full view-mount matrix (Dashboard/Reports/Planning/Settings
> rendered per identity), `#app` reset beyond caller navigation, and
> multi-tab `clearIndexedDbPersistence` fallback coverage.

**Goal:** Guarantee and test that after logout, A → B switch, or A → guest switch, zero previous signed-in user data remains visible in DOM, services, memory caches, `sessionStorage`, or Firestore local cache — while **keeping the guest namespace (`g:<guestId>`) intact**.

### Current Defects Verified

- [sync-service.js](../src/core/sync-service.js#L41-L44) (`stopSync()`) only invokes `unsubscribes`; it leaves `_debounceTimeouts`, `_pushChains`, `pendingWrites`, `lastPushTimes`, and `_pendingPullPromise` active.
- [backup-service.js](../src/core/backup-service.js#L41-L49) registers a 30s `setTimeout` and a `visibilitychange` listener with no teardown method.
- In-memory caches (`transactionsCache`, `accountsCache`, `GoalPlanner.goals`, `InvestmentTracker.investments`, `AnalyticsCache`, `PlanningDataManager.data`, `ViewPreloader.dataPreloaded`/`cloudPreloadPromise`/`cache`, `ClickTracker.history`) are never cleared on logout/switch.
- [firebase-config.js](../src/core/firebase-config.js#L97-L102) enables `persistentLocalCache` (multi-tab IndexedDB), which retains User A's Firestore docs across logout unless terminated and cleared.
- [main.js](../src/main.js#L150-L168) only removes `.mobile-nav` and navigates to `landing`; it does not clear open modals, toasts, `#app` view state, or route hash params (e.g. `#edit-expense?id=<userA-txId>`).

### Implementation Steps

1. **Create `SessionResetCoordinator` (`src/core/session-reset.js`):**
   - Execute on **logout**, **UID A → UID B**, **auth → guest**, and **unauthenticated transition** before mounting the next views or starting sync:
     1. Increment `AuthService` `sessionEpoch`.
     2. `SyncService.stopAndReset()`: unsubscribe listeners, `clearTimeout` all `_debounceTimeouts`, clear `pendingWrites`/`lastPushTimes`/`_pendingPullPromise`, detach old `_pushChains`.
     3. `BackupService.teardown()`: clear backup timer and remove `visibilitychange` listener.
     4. Clear all in-memory caches/singletons: `TransactionService.clearCache()`, `AccountService.clearCache()` (add), `goalPlanner.resetMemory()`, `investmentTracker.resetMemory()`, `analyticsCache.clear()`, `planningDataManager.clear()`, `ViewPreloader.clearCache()`, `ClickTracker.resetSession()`.
     5. Clear User A's `sessionStorage` (`NavigationState.clearState()`, dashboard filters, `DISMISSED_ANOMALIES_KEY`, `highlightTransactionId`).
     6. Remove `.mobile-nav`, open dialogs/overlays, and toasts; reset `#app` to landing/login; scrub sensitive query params from `window.location.hash` (`edit-expense?id=...`).
     7. Call `resetFirestoreCache()` in [firebase-config.js](../src/core/firebase-config.js) (`terminate(db)` + `clearIndexedDbPersistence(db)` + reset `dbInstance = null`, gracefully handling multi-tab lock errors).
   - **Namespace retention on logout:**
     - **Keep `g:<guestId>` guest data completely untouched** across login and logout.
     - Keep `u:<uid>` isolated in its own namespace (never merged into or exposed inside `g:<guestId>` or `u:<otherUid>`).
2. **Add `tests/security/session-isolation.test.js`:**
   - **A → logout:** Populate every store, cache, filter, `#edit-expense?id=...` hash param, and DOM view for User A (plus separate data in `g:<guestId>`) → logout → assert zero User A strings/amounts/IDs remain in DOM, service getters, `ViewPreloader`, `planningDataManager`, `analyticsCache`, or `sessionStorage`, **and** guest data under `g:<guestId>` is still intact when entering guest mode.
   - **A → B switch:** Seed distinct A and B datasets → mount Dashboard, Reports, FinancialPlanning, Settings, EditView → switch to B → assert every view/getter shows **only** B's data.
   - **A → guest:** Confirm guest sees only `g:<guestId>` data and zero User A records.
   - **In-flight race conditions:**
     - Debounced push for A fires after logout/switch to B → no write to Firestore or B's namespace.
     - Delayed `onSnapshot` callback for A arrives after switch to B → ignored (no merge, no `storage-updated`).
     - In-flight `pullFromCloud` for A resolves after logout → discarded by `sessionEpoch`.
     - Backup timer for A fires after logout → no-op.
   - **Account deletion:** Verify User A's local namespace wipe and `SessionResetCoordinator` execution while leaving guest namespace intact.

### Exit Criteria

- All 5 isolation scenarios pass deterministically in Vitest.
- Multi-tab Firestore cache-clear fallback is tested/documented.

---

## Phase 4 — Firestore Rules (`users/{userId}`), Cloud Account Deletion & Static Tests

**Goal:** Fix `users/{userId}` and explicit `delete` rules (leaving legacy top-level collections and `settings/{userId}` unchanged), delete the user's Firestore documents during user-initiated account deletion, and expand [firestore-delete-rules.test.js](../tests/security/firestore-delete-rules.test.js) with zero new dependencies.

> [!NOTE]
> **Shipped (with trims).** `firestore.rules` now has `isOwner()`/`isAllowedUserCollection()` helpers, an explicit `users/{userId}` profile block, and a nested `/{collectionId}/{docId}` block restricting read/create/update to the 8 allowlisted collections. **Deviation:** `delete` is owner-wide on all subcollections (not allowlist-gated) so the client wipe can remove stray docs written under the old broad rule — cross-user access is still denied by `isOwner`. **Deploy note:** rules changes are inert until deployed to the Firebase console. `account-deletion-service.js` gained `stepDeleteCloudData()` (deletes the 9 known paths: profile + 7 `*/data` docs + `backups/daily_backup`, with a verify pass that re-deletes docs reappearing from in-flight pushes), `SyncService.suspendPushes()` (required — `stopAndReset()` alone cannot block pushes scheduled by the local deletes themselves), and `deleteUser` is skipped when `cloudDeletionIncomplete` so the wipe stays retryable. **Trimmed:** subcollection enumeration — `listCollections()` does not exist in the Firebase Web SDK (server-side only), so stray subcollections are undiscoverable client-side; they become unreadable under the new rules and need console/Admin cleanup. Tests: parser extended for `function`/`in [...]`/calls/strings; new `users/{userId}` + allowlist cases; new `tests/security/account-deletion-cloud.test.js` (8 tests).

### Current Defects Verified

- [firestore.rules](../firestore.rules#L5-L7): the recursive wildcard `{document=**}` already matches zero or more path segments, so `match /users/{userId}/{document=**}` does cover the parent `users/{userId}` profile document written by `AuthService._updateUserProfile()` ([auth-service.js](../src/core/auth-service.js#L118)) — there is no path-matching denial today. The real gap is least-privilege: the single `allow read, write` rule lets the owner write **any** subcollection under `users/{userId}` (not just the 8 synced data types) and grants `delete` implicitly via `write`. The explicit profile + allowlisted-subcollection blocks below tighten that surface; they are not required for the profile write to succeed.
- [account-deletion-service.js](../src/core/Account/account-deletion-service.js#L140-L360): `stepDeleteUserData()` only deletes _local_ records (triggering debounced `setDoc` writes!) and never deletes Firestore documents (`users/{uid}`, `users/{uid}/{dataType}/data`, `users/{uid}/backups/daily_backup`) before calling `deleteUser(currentUser)` — leaving orphaned cloud data.
- [firestore-delete-rules.test.js](../tests/security/firestore-delete-rules.test.js) tests `users/{userId}/{document=**}` as one combined path rather than covering `users/{userId}` itself vs allowlisted subcollections and disallowed subcollections.

### Implementation Steps

1. **Update only the `users/{userId}` block in [firestore.rules](../firestore.rules#L4-L7) (leave top-level collections and `settings/{userId}` untouched):**
   - Explicitly split user profile doc and allowlisted subcollections with explicit `delete` rules (no new field-shape constraints that could reject existing docs):
     ```firestore
     function isOwner(userId) {
       return request.auth != null && request.auth.uid == userId;
     }

     function isAllowedUserCollection(collectionId) {
       return collectionId in [
         'blinkbudget_transactions',
         'blinkbudget_accounts',
         'custom_categories',
         'blink_settings',
         'blinkbudget_investments',
         'blinkbudget_goals',
         'blinkbudget_budgets',
         'backups'
       ];
     }

     match /users/{userId} {
       allow read, delete: if isOwner(userId);
       allow create, update: if isOwner(userId);

       match /{collectionId}/{docId} {
         allow read, delete: if isOwner(userId) && isAllowedUserCollection(collectionId);
         allow create, update: if isOwner(userId) && isAllowedUserCollection(collectionId);
       }
     }
     ```
   - Leave lines 13–77 (`transactions`, `accounts`, `investments`, `goals`, `budgets`, `settings/{userId}`, and default deny) unchanged.
2. **Add explicit cloud document deletion to [account-deletion-service.js](../src/core/Account/account-deletion-service.js):**
   - Confirm identity with `AuthService.getConfirmedUid()`.
   - Stop/cancel `SyncService` (`stopAndReset()`) and `BackupService.teardown()` _before_ any deletions so local deletes cannot fire debounced `setDoc` writes.
   - Delete every Firestore document belonging to that user **before** the Auth user: enumerate the `users/{uid}` subcollections — including arbitrary ones outside the fixed synced-key list — and delete all of their documents, plus the known paths (`users/{uid}/{dataType}/data` for all 7 synced keys and `users/{uid}/backups/daily_backup`) and the `users/{uid}` profile doc, using `deleteDoc()` — treating `not-found` as already deleted and recording any failures in `result.errors`.
   - Handle `auth/requires-recent-login` cleanly (surface re-auth prompt before wiping local data when possible, or clearly report incomplete deletion without leaving silent orphan cloud docs).
   - Call `deleteUser(currentUser)` only after cloud deletion succeeds, then purge User A's local namespace and run `SessionResetCoordinator` (leaving guest namespace intact).
   - Verify no other code modifies or migrates existing Firestore documents/transactions.
3. **Expand zero-dependency [firestore-delete-rules.test.js](../tests/security/firestore-delete-rules.test.js):**
   - Extend the rule parser to handle `function` helpers and `in [...]` list checks (keeping strict failure on unsupported syntax).
   - Add tests for:
     - `users/{userId}` itself (`read`, `create`, `update`, `delete` for owner, other user, unauthenticated).
     - `users/{userId}/{allowedCollection}/data` and `users/{userId}/backups/daily_backup` (`delete` when `request.resource` is `null`, cross-user denial, unauthenticated denial).
     - Arbitrary disallowed subcollections (e.g. `users/{userId}/unknown/doc`) denied.
   - Add unit tests for `AccountDeletionService` verifying `SyncService.stopAndReset()` runs first, all 9 Firestore doc paths are passed to `deleteDoc()` before `deleteUser()`, and failures/missing-reauth abort cleanly.

### Exit Criteria

- `firestore.rules` explicitly secures `users/{userId}` and allowlisted subcollections with explicit `delete` rules; legacy top-level and `settings/{userId}` blocks remain untouched.
- Expanded `tests/security/firestore-delete-rules.test.js` and account-deletion tests pass with zero new dependencies.

---

## Phase 5 — XSS Defense-in-Depth & Complete Regression Suite

**Goal:** Eliminate subtle sanitization/parsing/export gaps and add automated XSS regression tests for every imported, synced, restored, URL-derived, and rendered field.

### Current Defects Verified

- [security-utils.js](../src/utils/security-utils.js#L11-L36): `sanitizeInput()` returns `doc.documentElement.textContent`, turning `<script>alert("XSS")</script>Hello` into `'alert("XSS")Hello'` (script body text persists); regex fallback `/<[^>]*>?/gm` is brittle.
- [security-utils.js](../src/utils/security-utils.js#L110-L116): `escapeHtml()` leaves `"` and `'` unescaped — **unsafe inside quoted HTML attributes**.
- [dom-factory.js](../src/utils/dom-factory.js#L12) (`:49-51`): exposes an unguarded `innerHTML` option with `// safe-anything:ignore`.
- [TransactionListItem.js](../src/components/TransactionListItem.js#L295-L305): assigns `flagCategory.color` directly into inline style properties without hex/CSS-color validation.
- [backup-service.js](../src/core/backup-service.js#L368-L378): `_convertToCSV()` does not neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **18 raw `JSON.parse()` sites** bypass `safeJsonParse()`:
  - `src/components/DataManagementSection.js:470`
  - `src/core/analytics/AnalyticsCache.js:76,128`
  - `src/core/analytics/category-usage-service.js:27`
  - `src/core/analytics/TrendService.js:21`
  - `src/core/data-integrity-service.js:823,878`
  - `src/core/privacy-service.js:47,218,271,279,335`
  - `src/views/financial-planning/BudgetsSection.js:78,97`
  - `src/views/DashboardView.js:273,326`
  - `public/recovery.js:38` (standalone — add inline proto-pollution guard)
  - (Also review `src/utils/reports-utils.js:230` deep-clone pattern.)
- [security-validation.test.js](../tests/security/security-validation.test.js#L129-L138): prototype-pollution test only asserts `expect(result).toBeDefined()` and `typeof result === 'object'`.

### Implementation Steps

1. **Harden [security-utils.js](../src/utils/security-utils.js):**
   - Update `escapeHtml()` to escape `&`, `<`, `>`, `"`, and `'` (safe in both text and quoted attributes).
   - Update `sanitizeInput()` to strip executable/hidden subtrees (`script`, `style`, `iframe`, `object`, `embed`, `svg`, `math`) before extracting text, drop control characters, remove the brittle regex fallback, and enforce length limits consistently.
   - Add `sanitizeColor(value, fallback)` (strict `#rgb`/`#rrggbb`/`#rrggbbaa` or allowlisted `var(--...)`) and `sanitizeSafeUrl(url)` (`https:` / relative-path only; reject `javascript:`, `vbscript:`, `data:`).
   - Add `safeCsvCell(value)` neutralizing formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) in [backup-service.js](../src/core/backup-service.js#L368-L378).
   - Ensure `safeJsonParse` uses `Object.hasOwn` and strips `__proto__`, `constructor`, `prototype`.
2. **Eliminate raw `JSON.parse()` and unguarded `innerHTML`:**
   - Replace all 17 `src/` raw `JSON.parse()` sites with `safeJsonParse()` (and guard standalone [public/recovery.js](../public/recovery.js#L38)).
   - Audit every non-empty `innerHTML` site (`reports-ui.js`, `TrendBarChartCard.js`, `AccountDeletionSection.js`, `CustomCategoryManager.js`, `LoadingView.js`, `LoginView.js`, `dom-factory.js`) — migrate dynamic templates to DOM creation + `textContent` where simple, and deprecate/remove raw `innerHTML` option in `dom-factory.js`.
   - Apply `sanitizeColor()` everywhere user/imported colors enter inline styles or SVG attributes (`TransactionListItem.js`, `CustomCategoryManager.js`, charts, Sankey).
   - Add a lint check in `yarn run check` flagging new `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, and raw `JSON.parse` calls.
3. **Validate on client ingress boundaries (no Firestore doc rewrites):**
   - Sanitize/validate string, number, date, URL, and color fields on `BackupService.restoreBackup()` / `_applyRestoredData()`, `SyncService.mergeLocalWithCloud()`, and URL hash params (`Router.handleRoute()`), without corrupting legitimate text (`A & B`, Cyrillic categories).
4. **Build `tests/security/xss-regression.test.js` + tighten `security-validation.test.js`:**
   - Payload corpus (extending [test-data.js](../tests/security/test-data.js)): `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `<svg onload=alert(1)>`, `" onmouseover="alert(1)`, `' onclick='alert(1)`, `javascript:alert(1)`, `data:text/html,...`, CSS breakout `red; background:url(javascript:...)`, CSV formulas (`=CMD|' /C calc'!A0`), and `__proto__`/`constructor.prototype` JSON payloads.
   - Field-by-field render & ingress matrix:
     - **Transaction:** `category`, `description`/`note`, `tags[]`, `id`, `accountId`, `toAccountId`, `timestamp` (`TransactionListItem`, `TransactionList`, `EditView`, `DashboardView`, `ReportsView`, `WrappedView`).
     - **Account:** `name`, `type`, `id` (`AccountSection`, `AccountTypeCard`, `TransactionListItem`, `DashboardView`).
     - **Category:** `name`, `description`, `color`, `icon` (`CustomCategoryManager`, `CategorySelector`, `CategoryCard`, `category-chips`, `transaction-tags`).
     - **Budget:** `categoryName`, `period` (`BudgetsSection`, `BudgetProgress`, `BudgetSuggestion`, `BudgetSummaryCard`, `BudgetInsightsSection`).
     - **Goal:** `name`, `description`, `type`, `priority` (`GoalsSection`, `goals-list`, `goals-summary`).
     - **Investment:** `symbol`, `name`, `notes` (`InvestmentsSection`).
     - **System/UI/Imported:** `BackupService` restore & CSV export, `SyncService` cloud snapshot merge, `Router` hash params, `toast-notifications`, `ConfirmDialog`, `IntegrityReport`, `reports-ui`, `CashFlowSankeyCard`, `TrendBarChartCard`, `InsightsSection`.
   - Assert: zero injected `script`/`img`/`svg[onload]`/`iframe`/`object`/`embed`, zero `on*` attributes, zero `javascript:`/`vbscript:`/`data:text/html` URLs, zero `Object.prototype` pollution, neutralized CSV export cells.
   - Fix [security-validation.test.js](../tests/security/security-validation.test.js#L129-L138) to assert `Object.prototype.isAdmin === undefined` and `!Object.hasOwn(result, '__proto__')` (and update `:24-27` once `sanitizeInput` strips `<script>` body text).

### Exit Criteria

- `tests/security/xss-regression.test.js` passes across all enumerated entities and views.
- Zero unreviewed `innerHTML` or raw `JSON.parse` calls in `src/`.
- `security-validation.test.js` strictly enforces prototype-pollution prevention and attribute-safe HTML escaping.

---

## Phase 6 — Service Worker, CSP, Remove Telemetry Analytics & Release Controls

**Goal:** Harden VitePWA caching, HTTP security headers, and CI release checks, and completely remove Google/Firebase telemetry analytics (including `VITE_FIREBASE_MEASUREMENT_ID`).

> [!NOTE]
> **Telemetry removal shipped (companion plan G7); release checks partially shipped.** `firebase/analytics`, `initializeAnalytics()`, both `window.gtag(...)` calls, the GA/GTM CSP origins, and `VITE_FIREBASE_MEASUREMENT_ID` are gone from `src/`, `config/`, `netlify.toml`, and `.env.example`. `registerType: 'prompt'`, `skipWaiting: false`, the `recovery.*` `globIgnores`, and the `navigateFallbackDenylist` are in place; `scripts/verify-release.js` runs in CI and emits `dist-manifest-sha256.txt`; the Snyk skip is now a loud `::warning`. `X-XSS-Protection` is `0`, `img-src` is narrowed, and `Cross-Origin-Resource-Policy: same-origin` is set. **Still outstanding:** deploy-preview smoke verification (Google Sign-In popup, offline reload, controlled SW update prompt, zero CSP console errors) and reconciliation of any remaining header items below.

### Current Defects Verified

- **Telemetry analytics (to remove):**
  - [firebase-config.js](../src/core/firebase-config.js#L2) (`getAnalytics`, `isSupported`) and `:113-135` (`initializeAnalytics`).
  - [ReportsView.js](../src/views/ReportsView.js#L169-L170) and `:806-807` (`window.gtag('event', 'exception', ...)`).
  - [netlify.toml](../netlify.toml#L30) allows `https://www.googletagmanager.com`, `https://*.google-analytics.com`, and `https://*.analytics.google.com`.
  - [config/app.config.js](../config/app.config.js#L12) (`:51`, `:192`, `:203`) and [config/validate-env.cjs](../config/validate-env.cjs#L61) require/reference `VITE_FIREBASE_MEASUREMENT_ID`.
- **Service Worker ([vite.config.js](../vite.config.js)):**
  - `:43-59`: `registerType: 'autoUpdate'` + `skipWaiting: true` + `clientsClaim: true` conflicts with `onNeedRefresh()` confirmation dialog in [pwa.js](../src/pwa.js#L156-L173).
  - `globPatterns` precaches `recovery.html` / `recovery.js`, contradicting `Cache-Control: no-store` in [netlify.toml](../netlify.toml#L78-L87).
  - `:67-89`: unused `firebaseio.com` runtime rule with opaque `statuses: [0, 200]`, plus unused `cdn.jsdelivr.net/npm/chart.js` rule (Chart.js is bundled locally in [package.json](../package.json#L71)).
- **Headers & CI ([netlify.toml](../netlify.toml), [ci.yml](../.github/workflows/ci.yml)):**
  - `img-src 'self' data: https:` is overly broad.
  - `X-XSS-Protection: 1; mode=block` is deprecated (set `0`).
  - `snyk` silently passes when `SNYK_TOKEN` is absent.
  - `build` job only checks `test -f dist/index.html` — no post-build security assertions.

### Implementation Steps

1. **Remove telemetry analytics (keep local spending analytics in `src/core/analytics/*` intact):**
   - Remove `firebase/analytics` import and `initializeAnalytics()` from [firebase-config.js](../src/core/firebase-config.js).
   - Remove both `window.gtag(...)` exception calls in [ReportsView.js](../src/views/ReportsView.js#L169-L170) (`:806-807`), leaving local error handling intact.
   - Remove `https://www.googletagmanager.com`, `https://*.google-analytics.com`, and `https://*.analytics.google.com` from `Content-Security-Policy` in [netlify.toml](../netlify.toml#L30).
   - Remove `VITE_FIREBASE_MEASUREMENT_ID` from [config/app.config.js](../config/app.config.js#L12) (`:51`, `:192`, `:203`), [config/validate-env.cjs](../config/validate-env.cjs#L61), and `.env.example` (plus any config tests referencing it).
   - Update [SecuritySection.js](../src/components/SecuritySection.js) and `public/privacy-policy.html` to reflect zero third-party analytics/tracking (and remove unused `consent.analytics` dead code if nothing consumes it).
2. **Harden VitePWA config in [vite.config.js](../vite.config.js):**
   - Switch to `registerType: 'prompt'` with `skipWaiting: false` and drop unconditional `clientsClaim: true` so updates never swap chunks mid-auth or mid-sync.
   - Add `**/recovery.html`, `**/recovery.js`, `**/recovery.css` to `globIgnores` so recovery always loads fresh.
   - Remove unused `firebaseio.com` and `cdn.jsdelivr.net` `runtimeCaching` rules; keep Firestore/Auth APIs uncached and drop `statuses: [0, 200]` on non-static routes.
   - Keep `navigateFallbackDenylist` excluding `/recovery.html`, `/privacy-policy.html`, `/terms-of-service.html`, and `/api/`.
   - Handle `vite:preloadError` / stale-chunk errors gracefully with a refresh prompt.
3. **Tighten HTTP security headers in [netlify.toml](../netlify.toml):**
   - Narrow `img-src` (`'self' data: https://lh3.googleusercontent.com` if Google avatars are rendered, otherwise `'self' data:`).
   - Change `X-XSS-Protection` from `1; mode=block` to `0`.
   - Evaluate `Cross-Origin-Resource-Policy: same-origin` (verifying Google Sign-In popup compatibility with `COOP: same-origin-allow-popups` and Google Fonts CORS).
   - Keep `sw.js` at `Cache-Control: public, max-age=0, must-revalidate`.
4. **Add automated post-build release checks in [ci.yml](../.github/workflows/ci.yml):**
   - Add `scripts/verify-release.js` run right after `yarn run build`:
     - Fail if any `.map` files exist in `dist/`.
     - Fail if `dist/sw.js` references `firebaseio.com`, `firestore.googleapis.com`, `identitytoolkit`, or `cdn.jsdelivr.net`, or precaches `recovery.*`.
     - Fail if `dist/` or `netlify.toml` references `googletagmanager.com`, `google-analytics.com`, `gtag`, or `VITE_FIREBASE_MEASUREMENT_ID`.
     - Fail if `netlify.toml` contains wildcard proxy targets (`https://:splat`) or mismatched Node/Yarn versions.
     - Fail if `index.html` contains inline `on*=` attributes or inline `<script>` tags.
     - Emit a `dist-manifest-sha256.txt` release checksum artifact.
   - Make `snyk` skip status explicit (loud warning on PRs or required `SNYK_TOKEN` branch check).
5. **Reconcile stale security documentation:**
   - Update [Security Implementation Plan for BlinkBudget.md](../todo/Security%20Implementation%20Plan%20for%20BlinkBudget.md), [security-setup-guide.md](../docs/security-setup-guide.md), and [security-testing-checklist.md](../docs/security-testing-checklist.md) so claims match shipped reality (plaintext `localStorage`, zero telemetry analytics, actual CSP headers).

### Exit Criteria

- Zero references to `firebase/analytics`, `window.gtag`, `googletagmanager.com`, `google-analytics.com`, or `VITE_FIREBASE_MEASUREMENT_ID` remain.
- `scripts/verify-release.js` passes in CI and rejects intentional negative cases.
- Deploy-preview smoke check confirms Google Sign-In popup, offline reload, controlled SW update prompt, and zero CSP console errors.

---

## Testing Strategy Summary

| Test Layer                       | Location                                                                                   | What It Proves                                                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity & lazy-init unit tests  | `tests/security/auth-identity.test.js` (new)                                               | Zero Firebase init when logged out, no splash screen, no cloud access pre-confirmation, `last_known_uid`/`auth_hint` ignored for authz, `sessionEpoch` gating |
| Namespace & ownership tests      | `tests/security/storage-ownership.test.js` (new)                                           | UID/guest/local `localStorage` partitioning, adapter-stamped `userId`, spoofed-input rejection                                                                |
| Session isolation tests          | `tests/security/session-isolation.test.js` (new)                                           | Logout (guest data preserved), A → B, A → guest, in-flight race cancellation, DOM/cache/storage cleanliness                                                   |
| Firestore rules & deletion tests | Updated `tests/security/firestore-delete-rules.test.js` + account-deletion unit tests      | Explicit `users/{userId}` vs allowlisted subcollections, explicit `delete`, disallowed subcollections, `deleteDoc()` ordering before `deleteUser()`           |
| XSS & parsing regression tests   | `tests/security/xss-regression.test.js` (new) + strengthened `security-validation.test.js` | All rendered/imported/synced/URL fields, attributes, colors, URLs, CSV formulas, proto pollution                                                              |
| Release gate script              | `scripts/verify-release.js` (new)                                                          | No sourcemaps, no wildcard redirects, safe SW rules, no GA/GTM/`gtag`/`MEASUREMENT_ID`, CSP/HTML hygiene, version parity                                      |
