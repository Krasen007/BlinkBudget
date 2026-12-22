---
type: object
cluster: ui-system
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/styles/main.css
---

# Styles and tokens

PostCSS/CSS design system: tokens, base, layout/utilities, and component-scoped styles.

## Why this shape

Visual consistency and performance constraints (CSS-only animations, variables) are enforced in shared styles.

## Shape

- Entry: `styles/main.css` imports tokens/base/components/utilities.
- Tokens in `styles/tokens.css`; component styles under `styles/components/`.

Citations: `src/styles/main.css:1`, `src/styles/tokens.css:1`, `src/styles/base.css:1`

## Connected to

- **owns:** visual language and reusable styling primitives
- **owned-by:** views/components class usage
- **joins:** `components-and-utilities.md`, `../app-shell/bootstrap-main.md`
- **looks-like-but-is-not:** component behavior/logic

## If you change this

- **Hits:** appearance/responsiveness/accessibility across screens
- **Does not hit:** data persistence rules

## Surfaces

| Surface                       | Role |
| ----------------------------- | ---- |
| All rendered views/components | read |

## See

- Source: `src/styles/main.css`
- Source: `src/styles/tokens.css`
