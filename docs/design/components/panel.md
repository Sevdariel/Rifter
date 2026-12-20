# Panel usage rules

## Metadata

- Component: `Panel`
- Figma node: `28:2085` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2085
- Status: `accepted`
- Accepted on: `2026-12-20` within `28:1982`
- Related views: `/reports/:matchId`, `/matches` summary or empty-state compositions
- Related components: `Badge`, `Button`, `Spinner`, `Table`

## Purpose

Panel groups related coaching content into a readable container. Interactive panels are reserved for clickable moment summaries; static panels group report content without implying action.

## When to use

- Group a coaching moment, summary, metadata, or focused report section.
- Present a clickable moment summary when the whole panel has one clear destination or action.
- Provide visual separation between report content blocks without decorative cards.

## When not to use

- Do not use as a generic marketing card or decorative elevation effect.
- Do not nest panels deeply inside other panels.
- Do not make a panel interactive when it contains multiple independent actions.
- Do not use a panel when a table is the correct dense comparison format.

## Anatomy

| Part        | Required    | Rules                                                                |
| ----------- | ----------- | -------------------------------------------------------------------- |
| `Container` | yes         | Panel surface, token border, medium radius, internal padding.        |
| `Title`     | yes         | Short section or moment title.                                       |
| `Body`      | yes         | Supporting content or summary copy.                                  |
| `Actions`   | conditional | May compose buttons only when they belong to the same content group. |

## Variants

| Variant       | Use                                  | Notes                                                    |
| ------------- | ------------------------------------ | -------------------------------------------------------- |
| `Static`      | Passive content grouping             | Default report/moment container.                         |
| `Interactive` | Whole-panel click or keyboard action | Requires native link/button semantics in implementation. |

## States

| State       | Visual/behavior rules                                       | Notes                                              |
| ----------- | ----------------------------------------------------------- | -------------------------------------------------- |
| `Default`   | Static uses subtle border; interactive uses default border. | Baseline.                                          |
| `Hover`     | Interactive panel uses hover surface.                       | Not used for static panel.                         |
| `Focus`     | Interactive panel uses accepted focus ring.                 | Keyboard required.                                 |
| `Active`    | Not applicable                                              | Accepted design has no pressed state.              |
| `Selected`  | Not applicable                                              | Use table row selection or route state instead.    |
| `Disabled`  | Not applicable                                              | Do not show inactive clickable content as a panel. |
| `Loading`   | Panel may contain spinner/skeleton content.                 | Container remains stable.                          |
| `Error`     | Error may appear as content inside the panel.               | Use status text or toast depending on severity.    |
| `Empty`     | Empty content may appear inside the panel.                  | Copy must explain next action.                     |
| `Read-only` | Static panel is inherently read-only                        | Interactive panel is never read-only.              |

## Content rules

Titles are short noun phrases such as `Moment summary`. Body copy is concise and complete. Do not place raw JSON or internal diagnostics in product panels. Long coaching copy belongs in structured sections with paragraphs, not one dense unbroken block. All copy uses complete translation keys.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property               | Semantic token                                            |
| ---------------------- | --------------------------------------------------------- |
| Static fill            | `--rt-color-surface-panel`                                |
| Interactive hover fill | `--rt-color-surface-hover`                                |
| Static border          | `--rt-color-border-subtle`                                |
| Interactive border     | `--rt-color-border-default`                               |
| Focus border           | `--rt-color-focus-ring`                                   |
| Title text             | `--rt-color-text-primary`                                 |
| Body text              | `--rt-color-text-secondary`                               |
| Radius                 | `--rt-radius-md`                                          |
| Padding                | `--rt-space-16`                                           |
| Content gap            | `--rt-space-8`                                            |
| Border width           | `--rt-border-width-default`                               |
| Title typography       | `--rt-font-size-md`, `--rt-font-line-height-md`, semibold |
| Body typography        | `--rt-font-size-sm`, `--rt-font-line-height-sm`           |

## Accessibility

Static panels are ordinary content containers and are not focusable. Interactive panels must use exactly one native link or button behavior with an accessible name derived from the full panel purpose. Do not nest additional focusable controls inside a whole-panel link/button. Keyboard focus must be visible. Loading, empty, and error content must use semantic text/status patterns rather than color alone.

## Examples

- Static report content group: title plus grouped coaching copy.
- Interactive moment panel that opens moment details in a content modal.
- Loading report section using spinner inside a stable panel.
- Accepted review: `28:1982` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-1982

## Dependencies

May compose `Badge`, `Button`, `Spinner`, or text metadata. No shadow, image, illustration, or external asset dependency exists in the accepted taxonomy.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 2 design accepted before M4 views |
