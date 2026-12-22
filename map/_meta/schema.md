# System Map Schema

Closed node types for `map/`. Every card declares `type:` in YAML frontmatter.

## Node types

| type      | Location                     | Meaning                                                                            |
| --------- | ---------------------------- | ---------------------------------------------------------------------------------- |
| `object`  | `objects/<cluster>/*.md`     | A noun: data shape, service, view/component surface, or stable subsystem.          |
| `process` | `processes/*.md`             | A verb: a real movement that runs/follows (boot, navigate, log transaction, sync). |
| `effect`  | `effects/CONTEXT.md` (index) | Change-impact routing; not a card-per-change, just the catalog/index.              |

## Required frontmatter

### object

- `type: object`
- `cluster:` one of `app-shell`, `transactions`, `accounts-categories`, `planning-insights`, `persistence-sync`, `ui-system`
- `universe:` `live` | `leftover` | `ghost`
- `status:` `stub` | `verified` | `stale`
- `entity:` owning source path (or primary path)

### process

- `type: process`
- `status:` `stub` | `verified` | `stale`
- `consumes:` list of object card links/paths
- `produces:` list of object card links/paths

## Naming

- File names: kebab-case, descriptive (`transaction-service.md`).
- One fact, one home: cards cite source (`path:line`) and do not copy specs.
- `_index.md` files are generated (`python -I map/_tools/index.py map/objects/<cluster>`). Never hand-edit.
