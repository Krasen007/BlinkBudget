# BlinkBudget System Map - how to walk

This map is a **record library of nouns** (`objects/`), a small shelf of **verbs** (`processes/`), and a **change-impact index** (`effects/`). It exists so an agent editing BlinkBudget can find the owning code and first-order blast radius without reading the whole repo.

## Universes

| Universe   | Meaning                                                    |
| ---------- | ---------------------------------------------------------- |
| `live`     | In force. Implement and cite against these.                |
| `leftover` | Present but not the main path. Touch only if in scope.     |
| `ghost`    | Named/filed but not wired. Do not implement against these. |

## Name collisions (product word = code name)

- **Transaction** (product) = transaction record in `src/core/types.js` / `src/core/transaction-service.js`.
- **Account** = account record (`src/core/Account/account-service.js`); “Explore Accounts” in Reports groups by account type.
- **Category** = expense/income category (`src/core/custom-category-service.js`, `src/core/types.js`); expense “flags” are categories with `showAsCheckbox`.
- **Planning / Financial Planning** = `src/views/FinancialPlanningView.js` + `src/views/financial-planning/*` (not a separate backend).
- **StorageService** = compatibility bridge (`src/core/storage.js`) delegating to domain services; new logic belongs in domain services.
- **Router** = hash router in `src/core/router.js`; routes are registered in `src/router/routes.js`, guarded by `src/router/guard.js`.

## Walk

1. Open `AGENTS.md` → "Route by what you need" (catalog).
2. Open the cluster `_index.md` named by your task.
3. Open only the card(s) you need; follow `See` citations into source.
4. Before a risky change, open `effects/CONTEXT.md` and the named cards.

Keep context small: entry file + one index + one card should stay under ~8,000 tokens.
