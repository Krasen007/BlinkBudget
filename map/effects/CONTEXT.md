# Effects - change impact index

Catalog only. “If you are changing X, open these cards.” First-order hits; do not copy waterfalls. If this index and a card disagree, fix the card.

| If you change... | Open first | Usually does NOT hit (first-order) |
|---|---|---|
| Route names / hash params | `../objects/app-shell/router-and-routes.md`, `../objects/app-shell/view-lifecycle.md`, `../processes/navigate-route.md` | Firebase rules, transaction math |
| Boot / auth startup / local-mode | `../objects/app-shell/bootstrap-main.md`, `../objects/persistence-sync/auth-and-firebase.md`, `../processes/boot-startup.md` | Chart rendering, category colors |
| Transaction shape / persistence | `../objects/transactions/transaction-model.md`, `../objects/transactions/transaction-service.md`, `../objects/persistence-sync/storage-and-sync.md`, `../processes/log-transaction.md` | PWA manifest, CSS tokens |
| Add/Edit transaction UI | `../objects/transactions/transaction-form-flow.md`, `../objects/app-shell/router-and-routes.md`, `../processes/log-transaction.md` | Sync engine internals (unless data shape changes) |
| Dashboard/Reports filtering | `../objects/transactions/transaction-list-and-filters.md`, `../objects/planning-insights/analytics-and-reports.md` | Auth/bootstrap |
| Accounts / transfers / balances | `../objects/accounts-categories/accounts.md`, `../objects/transactions/transaction-service.md` | Forecast chart theme |
| Categories / tags / presets | `../objects/accounts-categories/categories-and-tags.md`, `../objects/accounts-categories/budgets-and-presets.md`, `../objects/transactions/transaction-form-flow.md` | Firebase init |
| Sync / backup / privacy / integrity | `../objects/persistence-sync/storage-and-sync.md`, `../objects/persistence-sync/backup-privacy-integrity.md`, `../processes/sync-data.md` | View-specific CSS only |
| Planning / goals / investments / forecast | `../objects/planning-insights/planning-surface.md`, `../objects/planning-insights/analytics-and-reports.md`, `../objects/planning-insights/goals-investments-forecast.md` | Router guard, login flow |

Status: Slice 2 baseline (object stubs verified against source paths/exports; 4 core process cards added). Expand with deeper citations during real edits.
