# Objects

Noun cards for BlinkBudget. Open a cluster index, then one card.

| Cluster                | What it covers                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `app-shell/`           | `main.js`, router/guard/routes, view-manager/preloader, PWA/install/mobile shell         |
| `transactions/`        | transaction type/model, TransactionService, Add/Edit/Dashboard/Reports transaction flows |
| `accounts-categories/` | accounts, categories/tags, budgets, presets, account/category UI                         |
| `planning-insights/`   | analytics, forecasts, goals, investments, Financial Planning/Reports insight surfaces    |
| `persistence-sync/`    | storage bridge, localStorage keys, Firebase/sync/auth/backup/privacy/integrity           |
| `ui-system/`           | styles, shared components/utilities, visual/interaction conventions                      |

Rule: cards cite source; they do not restate behavior that code already owns. Regenerate a cluster index after adding/changing cards:
`python -I map/_tools/index.py map/objects/<cluster>`
