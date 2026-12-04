Ran list source files
Analyzed prd.md:L1-139
Analyzed LoginView.js:L160-250
Analyzed TransactionForm.js:L180-260
Analyzed TransactionList.js:L60-140
Analyzed FeedbackLink.js:L1-138
Analyzed MobileNavigation.js:L1-100
Analyzed category-chips.js:L100-250
Analyzed CategoryCard.js:L170-216
Analyzed reports.css:L420-470
Analyzed NetworkStatus.js:L40-90
Ran search AccountSection for Delete and account type
Ran search CSS for nav and color tokens
Analyzed LandingView.js:L1-450
Analyzed LoginView.js:L250-370
Analyzed tokens.css:L1-120
Analyzed LoginView.js:L370-500
Analyzed LandingView.js:L450-554
Analyzed AccountSection.js:L370-420
Analyzed AccountSection.js:L690-755
Analyzed mobile.css:L210-302
Analyzed confirm-dialog-loader.js:L1-21
Analyzed LoginView.js:L500-617
Analyzed hero.css:L1-300
Analyzed constants.js:L1-120
Analyzed ExpandableSection.js:L1-80
Analyzing SettingsView.js:L1-150
Viewed reports.css:380-150
Analyzed SettingsView.js:L1-200
Analyzed TransactionForm.js:L1-180
Analyzed category-chips.js:L250-420
Analyzed hero.css:L300-600
Ran find existing test files
Ran search for accessibility and color helper usage · Exited with code 1
Analyzed CategoryCard.js:L1-170
Analyzed hero.css:L600-757
Analyzed category-chips.js:L1-120
Analyzed base.css:L155-179
Analyzed AccountSection.js:L350-420
Analyzed category-chips.js:L420-500
Analyzed category-chips.test.js:L1-250
Analyzed design-tokens.test.js:L1-120
Analyzed click-tracking-service.js:L1-90
Analyzed mobile-navigation.test.js:L1-100
Analyzed account-section.test.js:L1-100
Analyzed transaction-form.test.js:L1-100
Ran calculate WCAG contrast ratios for candidate tokens
Analyzed ui.css:L270-310
Analyzed LoginView.js:L80-160
Analyzed LoginView.js:L40-80
Analyzed MobileNavigation.js:L100-190

Here is an implementation plan and set of recommendations for each of the seven items, grounded in the current codebase, design tokens, and existing tests.

---

### 1. Settings De-duplication & Guide Collapse

- **Deduplicate Account Name & Type** — [AccountSection.js](file:///f:/AI/repos/BlinkBudget/src/components/AccountSection.js#L380-L396)
  - `accountType` currently renders unconditionally under `accountName` using `getAccountTypeLabel(account.type)`.
  - **Change:** Compare `account.name.trim().toLowerCase()` with `typeLabel.toLowerCase()` and omit appending `accountType` when they match (e.g., `"Cash"` with type `cash`, or `"Other"` with type `other`).
- **Collapse & Trim Reporting Guide** — [FeedbackLink.js](file:///f:/AI/repos/BlinkBudget/src/components/FeedbackLink.js#L63-L136)
  - **Change:** Wrap `guideSection` inside the existing [ExpandableSection.js](file:///f:/AI/repos/BlinkBudget/src/components/ExpandableSection.js#L9-L35) component (`title: 'How to Report Issues'`, `defaultExpanded: false`, `storageKey: 'settings-feedback-guide-expanded'`), or a styled `<details>` element.
  - Trim the 5-step list down to the 2–3 non-obvious items (steps to reproduce, browser/device, optional screenshot), removing `"Click the link above"` and `"Click New issue"`.
  - Deduplicate the destination or intent of `"view existing issues"` vs `"📝 Open GitHub Issues"` (or move `"view existing issues"` directly under the primary button as a secondary link).

---

### 2. Contrast Fixes (>= 4.5:1) & Link Target Size (>= 24px)

- **Root Cause:** Four of the five failures come from using `--color-primary` (`--color-primary-500: hsl(250, 84%, 60%)`, `rgb(96, 67, 239)`) as **foreground text** on dark backgrounds (`--color-background`, `--color-surface`, and `rgb(30, 27, 49)`). Meanwhile, [tokens.css](file:///f:/AI/repos/BlinkBudget/src/styles/tokens.css#L32) already defines `--color-primary-300: hsl(250, 84%, 70%)` (`rgb(136, 114, 243)`), which achieves:
  - **5.45:1** on `--color-background` (`hsl(240, 10%, 4%)`)
  - **4.89:1** on `--color-surface` (`hsl(240, 10%, 10%)`)
  - **4.58:1** on `rgb(30, 27, 49)`
- **Token Addition (Recommended):** Add `--color-primary-text: var(--color-primary-300);` in [tokens.css](file:///f:/AI/repos/BlinkBudget/src/styles/tokens.css#L40-L43) and [critical.css](file:///f:/AI/repos/BlinkBudget/src/styles/critical.css#L9-L14) (and optionally `COLORS.PRIMARY_TEXT` in [constants.js](file:///f:/AI/repos/BlinkBudget/src/utils/constants.js#L31-L33)) so text/link colors stay decoupled from button fills.
- **Per-Element Fixes:**
  1. **Active bottom-nav** — [mobile.css](file:///f:/AI/repos/BlinkBudget/src/styles/mobile.css#L254-L266) & [critical.css](file:///f:/AI/repos/BlinkBudget/src/styles/critical.css#L198-L200) (component in [MobileNavigation.js](file:///f:/AI/repos/BlinkBudget/src/components/MobileNavigation.js#L48-L65)): Change `.mobile-nav-item.active` and `.mobile-nav-item.active .mobile-nav-label` from `var(--color-primary)` to `var(--color-primary-text)` (`4.58:1`; lowering the active pill alpha from `0.1` to `0.08` gives extra margin).
  2. **Landing hero subtitle** — [hero.css](file:///f:/AI/repos/BlinkBudget/src/styles/hero.css#L53-L58) (`.hero-tagline`, rendered at [LandingView.js](file:///f:/AI/repos/BlinkBudget/src/views/LandingView.js#L87-L89)): Change `color: var(--color-primary)` to `var(--color-primary-text)` (`5.45:1`).
  3. **Login `"Forgot Password?"`** — [LoginView.js](file:///f:/AI/repos/BlinkBudget/src/views/LoginView.js#L559-L571): Change `color: COLORS.PRIMARY` to `var(--color-primary-300)` / `COLORS.PRIMARY_TEXT` (`5.45:1`), and give the button `min-height: 24px` (or `44px` touch target) with `align-self: flex-end`.
  4. **Settings `"view existing issues"`** — [FeedbackLink.js](file:///f:/AI/repos/BlinkBudget/src/components/FeedbackLink.js#L121-L125): Change `issueLink.style.color` to `var(--color-primary-300)` (`4.89:1` on `--color-surface`), and style it as `display: inline-flex; align-items: center; min-height: 24px; padding: 2px 4px;` so its height meets the 24px minimum target size instead of 17px.
  5. **Settings `"Delete"` button** — [AccountSection.js](file:///f:/AI/repos/BlinkBudget/src/components/AccountSection.js#L700-L711) & [ui.css](file:///f:/AI/repos/BlinkBudget/src/styles/components/ui.css#L285-L289): White `#fff` on `--color-error` (`rgb(240, 66, 66)`) is `3.77:1`. Use `--color-error-dark` (`hsl(0, 85%, 40%)`, already in [tokens.css](file:///f:/AI/repos/BlinkBudget/src/styles/tokens.css#L92), **6.48:1** with `#fff`) or add `--color-danger-bg: hsl(0, 85%, 45%)` (**5.40:1**) for `deleteBtn` and `.btn-danger`.
  - _(Note on [NetworkStatus.js](file:///f:/AI/repos/BlinkBudget/src/components/NetworkStatus.js#L58-L68): adding `container.style.visibility = 'hidden'; container.setAttribute('aria-hidden', 'true');` when online alongside `opacity: 0` also prevents automated DOM probes from scanning hidden off-screen text.)_

---

### 3. Category Picker Visible Affordance / Wrapping

- **Current Behavior:** [category-chips.js](file:///f:/AI/repos/BlinkBudget/src/utils/form-utils/category-chips.js#L144-L210) creates a 2-row `gridAutoFlow: 'column'` container (`overflowX: 'auto'`) and hides scrollbars via `scrollbarWidth: 'none'` and `#category-chip-scrollbar-hide`. Note that [category-chips.test.js](file:///f:/AI/repos/BlinkBudget/tests/form-utils/category-chips.test.js#L212-L240) explicitly asserts `gridTemplateRows === 'repeat(2, 1fr)'`, `overflowX === 'auto'`, `scrollSnapType === 'x mandatory'`, and `wheel` -> `scrollBy`.
- **Recommended Plan (Hybrid — preserves 3-click mobile ergonomics & existing unit-test contract):**
  1. **Expose the hidden scroll & page state:** Remove `scrollbarWidth: 'none'` and the injected `#category-chip-scrollbar-hide` rule, or style a thin visible scrollbar in CSS (`scrollbar-color: var(--color-border-strong) transparent`).
  2. **Add page controls + indicator below `container` inside `categoryGroup`:** Render a compact footer bar (`‹`, page dots / `"Page 1 of 4"` or `"1–6 of 23"`, `›`) only when `rawCats.length > pageSize`, plus a right-edge fade cue when `scrollLeft + clientWidth < scrollWidth - 2`. Clicking `‹`/`›` calls `container.scrollBy({ left: ±container.clientWidth, behavior: 'smooth' })`.
  3. **Add a `"Show all (23)"` toggle button:** Clicking it switches `container` from the 2-row horizontal paged grid (`gridAutoFlow: 'column'`) to a full wrapping grid (`gridAutoFlow: 'row'`, `gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))'`, `gridTemplateRows: 'auto'`) so users on any viewport can see all categories at once without sideways scrolling.
  4. **Desktop column scaling:** At `>= 768px` / `>= 1024px`, increase visible columns per page (e.g., 5–6 columns via CSS class instead of hardcoded `/ 3` inline JS) or default to expanded/wrapping on desktop where vertical space is unconstrained.
- **Alternative (Simpler, breaks existing grid test):** Replace the horizontal paged grid entirely with a wrapping CSS grid (`grid-template-columns: repeat(3, 1fr)` on mobile, `repeat(auto-fill, minmax(120px, 1fr))` on desktop) and update [category-chips.test.js](file:///f:/AI/repos/BlinkBudget/tests/form-utils/category-chips.test.js#L212-L240) accordingly. Trade-off: 23 wrapped chips (~8 rows on 375px) will push the note field below the fold on mobile.

---

### 4. Unclip Category Card Insight Text

- **Current Behavior:** [CategoryCard.js](file:///f:/AI/repos/BlinkBudget/src/components/CategoryCard.js#L202-L213) appends `insightEl` as an unclassed `<div>`, which [reports.css](file:///f:/AI/repos/BlinkBudget/src/styles/components/reports.css#L439-L450) matches with `.category-card > div { white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }` at `<= 767px`.
- **Change:**
  1. Add `insightEl.className = 'category-card-insight';` and `insightEl.title = relevantInsight.message;` in [CategoryCard.js](file:///f:/AI/repos/BlinkBudget/src/components/CategoryCard.js#L203-L211). (Optionally move its inline styles into CSS.)
  2. In [reports.css](file:///f:/AI/repos/BlinkBudget/src/styles/components/reports.css#L443-L450), change the mobile rule from `.category-card > div` to `.category-card > div:not(.category-card-insight)` and add `.category-card-insight` rules with `white-space: normal; overflow-wrap: anywhere; line-height: 1.35;`.
  3. **Alternative if card heights in the 2-column mobile grid look uneven:** Span `.category-card-insight` across full width or keep cards `align-items: stretch` so wrapped 2–3 line insights remain clean and fully readable without tapping or hovering.

---

### 5. Confirm Before Clearing Speed Tracking Stats

- **Current Behavior:** [TransactionList.js](file:///f:/AI/repos/BlinkBudget/src/components/TransactionList.js#L78-L121) calls `ClickTracker.clearHistory()` immediately on click or `Enter`/`Space`.
- **Change:**
  1. Reuse [openConfirmDialog](file:///f:/AI/repos/BlinkBudget/src/utils/confirm-dialog-loader.js#L9-L21) (already used for destructive actions so a failed dynamic import never proceeds silently).
  2. In `metricsDisplay`'s click listener:
     - Check if there is any recorded history (if `metrics.averageClicks === 0 && metrics.averageDuration === 0`, return early or show a brief info toast instead of prompting).
     - Otherwise call `await openConfirmDialog({ title: 'Clear Speed Metrics', message: 'Reset your click and entry-time averages? This cannot be undone.', confirmText: 'Clear', cancelText: 'Cancel', onConfirm: () => { /* clearHistory(), refresh clicksText/timeText, flash COLORS.SUCCESS */ } })`.
  3. Add `metricsDisplay.setAttribute('aria-label', 'Clear speed tracking history')` so screen readers announce the button's action rather than only the numeric text.
  4. Add a targeted unit test verifying `ClickTracker.clearHistory()` is not invoked until `onConfirm` fires.

---

### 6. Rewrite & Slim Down Landing Page

- **Current Behavior:** [LandingView.js](file:///f:/AI/repos/BlinkBudget/src/views/LandingView.js#L65-L469) has 6 sections with repetitive claims (`"beautiful, actionable insights"`, `"beautiful visualizations"`, `"effortless and even enjoyable"`), 4 hero emoji pills, a 3-step emoji card row (`💵`, `🏷️`, `📈`), an 8-card emoji feature grid, and 4 stacked/2-col `600x400` screenshots creating a ~3,554px section.
- **Change:**
  1. **Reduce sections from 6 to 4** (Hero -> Interactive Preview -> Concrete Capabilities -> Final CTA + Footer):
     - **Hero:** Keep icon, `BlinkBudget`, high-contrast tagline (`"Log an expense in 3 taps."`), 1 concrete sentence (`"Enter the amount, pick a category, done. Saved offline on your device with optional cloud sync."`), and primary CTA. Drop the 4 redundant hero feature pills (or replace with a plain 1-line spec strip: `"Offline PWA · Local-first · Open source (GPL-3.0)"`).
     - **Compact Screenshot Preview:** Replace the 4-frame vertical wall (`createScreenshotsSection`) with a **tabbed single preview** (tabs: `3-Tap Entry`, `Reports`, `Planning`, `Settings`) that swaps one constrained `<img>` and 1-line caption. This keeps all 4 views inspectable while cutting ~2,400px+ of vertical scroll on mobile.
     - **Merge "How It Works" + "Features" into 4 concrete, non-emoji items:** Replace the 3-step row and 8-card emoji grid with 3–4 short cards/rows describing real mechanics without vague adjectives or emojis:
       1. _3-tap entry_ — Quick amount presets and frequency-sorted category chips auto-save on tap.
       2. _Offline & local-first_ — Stored in `localStorage` so logging works with no signal; syncs when signed in.
       3. _Monthly breakdowns & budgets_ — Category totals, spending trends, and budget thresholds at a glance.
       4. _Your data, exportable_ — CSV and JSON backup exports anytime; open-source GPL-3.0 with no ads.
     - **Final CTA:** Tighten copy to `"Start logging locally in seconds — sign in later only if you want sync."`
  2. Clean up unused `.steps-grid` / `.step-card` / `.hero-features` CSS in [hero.css](file:///f:/AI/repos/BlinkBudget/src/styles/hero.css) per `AGENTS.md` (remove dead CSS when removing features).

---

### 7. Accessible Names for Login & Transaction Note Inputs

- **Current Behavior:**
  - [LoginView.js](file:///f:/AI/repos/BlinkBudget/src/views/LoginView.js#L212-L224): `emailInput` and `passwordInput` only set `placeholder` (`'Email'`, `'Password'`), with no `id` or `<label>`/`aria-label`. _(Note: the password reset modal at [LoginView.js](file:///f:/AI/repos/BlinkBudget/src/views/LoginView.js#L68-L73) has the same unlabeled `emailInput`.)_
  - [TransactionForm.js](file:///f:/AI/repos/BlinkBudget/src/components/TransactionForm.js#L213-L223): `noteField` (`id="transaction-note-input"`) only sets `placeholder`, whereas `accLabel`, `amountLabel`, and `catLabel` in the same file ([TransactionForm.js](file:///f:/AI/repos/BlinkBudget/src/components/TransactionForm.js#L58-L62)) already use `.visually-hidden` `<label for="...">` elements.
- **Change:**
  - **Transaction Note ([TransactionForm.js](file:///f:/AI/repos/BlinkBudget/src/components/TransactionForm.js#L213-L243)):** Add a `<label>` with `for="transaction-note-input"`, `className = 'visually-hidden'`, and `textContent = getCopyString('transaction.notes') || 'Notes (optional)'` right before `noteField`, keeping `placeholder` as the hint.
  - **Login Inputs ([LoginView.js](file:///f:/AI/repos/BlinkBudget/src/views/LoginView.js#L68-L73), [L212-L224](file:///f:/AI/repos/BlinkBudget/src/views/LoginView.js#L212-L224)):** Assign unique IDs (`login-email-input`, `login-password-input`, and `reset-email-input`), pair each with a real `<label for="...">` element (either visible above the input—recommended on auth forms so labels don't vanish when typing—or `.visually-hidden` to preserve the current minimal layout), and keep `placeholder` as the hint.

---

### Suggested Verification After Implementing

1. Run targeted Vitest suites for modified modules (`yarn test tests/form-utils/category-chips.test.js`, `tests/utilities/transaction-form.test.js`, `tests/Account/account-section.test.js`, `tests/components/mobile/mobile-navigation.test.js`, `tests/system/design-tokens.test.js`, plus new/updated tests for `TransactionList` confirmation and `LoginView` labels).
2. Run `yarn run check` (JS lint, CSS lint, formatting, and docs validation) and `yarn run build`.
3. Re-run the DOM accessibility/contrast/overflow probe at `375px` and `1280px` across Landing, Login, Dashboard/Add, Reports, and Settings to confirm 0 contrast failures, 0 missing accessible names, and no hidden horizontal chip overflow or clipped insight text.
