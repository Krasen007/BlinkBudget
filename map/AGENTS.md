# BlinkBudget - System Map

BlinkBudget is a local-first vanilla JS expense tracker (log a purchase in 3 clicks). This map helps a later agent answer “where is X?” and “what else moves if I change Y?” without slurping the repo.

## Where things live

| Folder        | What it holds                                                                             |
| ------------- | ----------------------------------------------------------------------------------------- |
| `objects/`    | noun cards: core shapes/services, UI surfaces, data stores (clustered)                    |
| `processes/`  | verb cards: real movements (boot, navigate, log/sync) - add only after nouns are verified |
| `effects/`    | change-impact index: “if changing X, open these cards”                                    |
| `_meta/`      | schema (closed node types)                                                                |
| `_templates/` | blank object/process starters                                                             |
| `_tools/`     | stdlib scripts: `index.py` builds indexes, `links.py` checks links/inputs                 |

Name collisions / universes: see [CONTEXT.md](CONTEXT.md).

## Route by what you need

| If                                                  | Go to                                                                | Then stop at                        |
| --------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------- |
| understand app boot / routing / views               | [objects/app-shell](objects/app-shell/_index.md)                     | the card that names the source file |
| change transaction add/edit/list behavior           | [objects/transactions](objects/transactions/_index.md)               | the card + cited source             |
| change accounts, categories, budgets, tags, presets | [objects/accounts-categories](objects/accounts-categories/_index.md) | the card + cited source             |
| change reports/insights/planning/forecast           | [objects/planning-insights](objects/planning-insights/_index.md)     | the card + cited source             |
| change storage/sync/auth/backup/privacy             | [objects/persistence-sync](objects/persistence-sync/_index.md)       | the card + cited source             |
| change styles/components/shared UI utilities        | [objects/ui-system](objects/ui-system/_index.md)                     | the card + cited source             |
| before editing a cross-cutting behavior             | [effects](effects/CONTEXT.md)                                        | the named cards (first-order only)  |

## The one rule

The source tree is truth. Cards cite `path:line`; if card and code disagree, fix the card. Do not load whole clusters - open the index, then the specific card.
