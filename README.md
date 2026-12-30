# BlinkBudget

**Track your expenses in 3 clicks.** BlinkBudget is an extremely fast, local-first expense tracker with beautiful, actionable insights — no account required to start.

[Try it live](https://blinkbudget.netlify.app) · [Android APK](https://github.com/Krasen007/BlinkBudget/releases/download/v1.26/blinkbudget-signed.apk) · [Docs](docs/prd.md)

<img src="public/screenshot-desktop.png" alt="BlinkBudget dashboard on desktop" width="720"/>

<img src="public/screenshot-mobile.png" alt="BlinkBudget on mobile" width="360"/>

## Quick start

**Web (no install):** open [blinkbudget.netlify.app](https://blinkbudget.netlify.app) — it works offline as a PWA, and you can add it to your home screen.

**Android:** download the [APK](https://github.com/Krasen007/BlinkBudget/releases/download/v1.26/blinkbudget-signed.apk) and install it directly. It's a Trusted Web Activity, so it always runs the latest version from the web.

**From source** (Node 26+, Yarn 4+):

```bash
git clone https://github.com/Krasen007/BlinkBudget.git
cd BlinkBudget
yarn install
yarn run dev   # http://localhost:3000
```

Your first expense takes 3 clicks: **Add → amount → category**. It's stored locally right away, online or offline.

## Features

### Lightning-fast entry

- 3-click expense logging — amount, category, done. Selecting a category saves automatically.
- Dynamic quick-amount presets that learn your most-used amounts.
- Works fully offline; signed-in users sync with Firebase in the background.
- Optional transaction notes, tags, and custom categories you can reorder.

### Transactions

- Expenses, income, transfers, and refunds — type `-` in the amount field to log a refund.
- Undo toast after deletions, long-press to duplicate or enter bulk-edit mode.
- Split a transaction in two, reschedule dates in bulk, filter by category, tag, account, or date.
- Editing shows ghost entries for historical context; Enter saves.

### Insights

- Spending intelligence: top movers, recurring subscription detection, 12-month category history strips, and a year-over-year timeline.
- Anomaly detection that judges each purchase against its own category, with dismissals that persist and a configurable sensitivity threshold.
- Personal inflation rate, savings-rate tracking, and key monthly takeaways.
- A Sankey cash-flow chart and other hand-tuned visualizations.

### Financial planning

Six sections covering net worth, income/expense forecasts, account balance projections, investment holdings, savings goals, budget limits, and personalized recommendations — advanced features progressively unlock as you build your logging habit.

### Reports & Wrapped

Quarter-based period navigation, per-account-type breakdowns ("Explore Accounts"), honest percentage tooltips when categories are hidden, and a "Year in Review" slide deck of your spending year.

### Privacy & security

- Local-first: your data lives on your device; the cloud is only a sync layer.
- No third-party analytics or tracking, ever.
- Daily automatic cloud backups to Firebase (requires sign-in; skipped offline), one-click restore, a full JSON emergency export, and CSV export with optional date-range filtering.
- Guest mode works without signing in; full account deletion wipes your data.

## Tech stack

- **Vanilla JavaScript** (ES6 modules) + Vite — no frameworks, no runtime UI dependencies
- **Vanilla CSS** with custom properties and PostCSS
- **Firebase** for auth and sync, **localStorage** as the working store
- **Vitest** for tests, **vite-plugin-pwa** for offline support
- Deployed on **Netlify**; Android via **Trusted Web Activity**

## Development

```bash
yarn run dev     # dev server on :3000
yarn run build   # production build to dist/
yarn run preview # preview the production build
yarn test        # unit tests (Vitest)
yarn run check   # lint + stylelint + prettier — run before committing
yarn run fix     # auto-fix lint/format issues
```

The codebase favors small functional components returning DOM elements, standard DOM events for state, and a hash-based router. See `AGENTS.md` for contributor conventions and `docs/prd.md` for product requirements.

## License

[GPL-3.0](LICENSE)
