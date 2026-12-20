# Navigation usage rules

## Metadata

- Component: `Navigation`
- Figma node: `24:536` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-536; shell fragment `24:542` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-542
- Status: `accepted`
- Accepted on: `2026-12-20` within `24:298`
- Related views: `/matches`, `/reports/:matchId`, `/dev`
- Related components: Not applicable — the accepted shell currently composes text-only nav items.

## Purpose

Navigation identifies the product and provides access to real top-level sections. In M4 it intentionally stays minimal: the wordmark and the real `Matches` section, without placeholder destinations.

## When to use

- Render the persistent product shell header on product routes.
- Provide navigation to implemented top-level sections.
- Show the current section through the active nav item state.

## When not to use

- Do not add disabled or dead navigation items for unimplemented sections.
- Do not use nav items for row-level actions; use `Button`.
- Do not use the shell as a marketing hero or brand showcase.
- Do not copy the dev harness layout beyond its functional inventory.

## Anatomy

| Part       | Required | Rules                                                                |
| ---------- | -------- | -------------------------------------------------------------------- |
| `Wordmark` | yes      | Plain text `Rifter`; no logo mark in M4.                             |
| `Nav item` | yes      | Links to real sections; one active item maximum.                     |
| `Shell`    | yes      | Full-width top bar with bottom border and compact horizontal rhythm. |

## Variants

| Variant              | Use                               | Notes                                 |
| -------------------- | --------------------------------- | ------------------------------------- |
| `Nav item`           | Top-level destination             | Only real implemented destinations.   |
| `Navigation / Shell` | Persistent product shell fragment | Composes wordmark and real nav items. |

## States

| State       | Visual/behavior rules                                   | Notes                                                 |
| ----------- | ------------------------------------------------------- | ----------------------------------------------------- |
| `Default`   | Muted readable text.                                    | Inactive destination.                                 |
| `Hover`     | Brighter text or subtle affordance.                     | Pointer-only.                                         |
| `Focus`     | Accepted focus ring or clearly visible focus treatment. | Keyboard required.                                    |
| `Active`    | Gold accent text.                                       | Current route/section.                                |
| `Disabled`  | Present in design matrix but not used in product shell. | Dead destinations must be omitted instead.            |
| `Selected`  | Same meaning as active for navigation.                  | Use active terminology.                               |
| `Loading`   | Not applicable                                          | Navigation does not load independently.               |
| `Error`     | Not applicable                                          | Routing errors belong to page-level feedback.         |
| `Empty`     | Not applicable                                          | Shell always has wordmark and at least one real item. |
| `Read-only` | Not applicable                                          | Navigation is interactive by definition.              |

## Content rules

Use short destination labels such as `Matches`. The wordmark is exactly `Rifter`. Environment markers are not part of the accepted shell fragment; a dev-only marker requires a separate design decision before use. Labels must be complete translation keys and must not be assembled by concatenation.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property                 | Semantic token                                  |
| ------------------------ | ----------------------------------------------- |
| Shell fill               | `--rt-color-surface-header`                     |
| Shell border             | `--rt-color-border-subtle`                      |
| Nav hover fill           | `--rt-color-surface-hover`                      |
| Default nav text         | `--rt-color-text-secondary`                     |
| Hover nav text           | `--rt-color-text-primary`                       |
| Active nav text          | `--rt-color-status-important-text`              |
| Muted meta text          | `--rt-color-text-muted`                         |
| Focus ring               | `--rt-color-focus-ring`                         |
| Typography               | `--rt-font-size-sm`, `--rt-font-line-height-sm` |
| Wordmark weight          | `--rt-font-weight-bold`                         |
| Active nav weight        | `--rt-font-weight-semibold`                     |
| Nav radius               | `--rt-radius-xs`                                |
| Shell horizontal padding | `--rt-space-24`                                 |
| Shell vertical padding   | `--rt-space-8`                                  |
| Shell item spacing       | `--rt-space-16`                                 |
| Nav horizontal padding   | `--rt-space-12`                                 |
| Nav vertical padding     | `--rt-space-8`                                  |
| Nav item gap             | `--rt-space-8`                                  |
| Border width             | `--rt-border-width-default`                     |

## Accessibility

Use semantic `header` and `nav` landmarks with an accessible nav label. Nav destinations are native links. Active route uses `aria-current="page"`. Keyboard focus must be visible. Do not place interactive row actions inside the navigation landmark. The wordmark may link home only if a real home route exists; otherwise it is text.

## Examples

- Product shell with `Rifter` and active `Matches` on `/matches`.
- Product shell with inactive `Matches` while viewing a report detail.
- Accepted review: `24:298` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-298

## Dependencies

Depends on router state to determine active item. No external assets, logo files, or environment-services data are required.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 1 design accepted before M4 views |
