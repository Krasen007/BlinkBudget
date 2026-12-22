---
type: object
cluster: accounts-categories
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/custom-category-service.js
---

# Categories and tags

Category definitions (including custom/flag categories) and transaction tag behavior.

## Why this shape

Fast logging depends on category chips/tags being predictable and synced; analytics also group by category.

## Shape

- `custom-category-service.js` stores/edits/reorders categories and emits updates.
- Tag helpers/components support selection/filtering; tags are optional on transactions.

Citations: `src/core/custom-category-service.js:1`, `src/utils/form-utils/category-chips.js:1`, `src/utils/form-utils/transaction-tags.js:1`

## Connected to

- **owns:** category/tag domain + selection affordances
- **owned-by:** local storage + settings/domain services
- **joins:** `../transactions/transaction-form-flow.md`, `../planning-insights/analytics-and-reports.md`
- **looks-like-but-is-not:** account type grouping

## If you change this

- **Hits:** add/edit form, filters, reports/insights grouping, sync payloads for categories
- **Does not hit:** auth flow

## Surfaces

| Surface                                        | Role       |
| ---------------------------------------------- | ---------- |
| Transaction form / manager / dashboard filters | read/write |

## See

- Source: `src/core/custom-category-service.js`
- Source: `src/components/CustomCategoryManager.js`
