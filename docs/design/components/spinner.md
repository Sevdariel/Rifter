# Spinner usage rules

## Metadata

- Component: `Spinner`
- Figma node: `28:2095` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2095
- Status: `accepted`
- Accepted on: `2026-12-20` within `28:1982`
- Related views: `/matches`, `/reports/:matchId`
- Related components: `Button`, `Table`, `Panel`

## Purpose

Spinner communicates that the system is actively loading or processing when duration is unknown. It provides feedback without blocking the entire interface unnecessarily.

## When to use

- Inline loading inside a button while preventing duplicate activation.
- Section-level loading for a table or report panel.
- Panel-level loading where preserving layout is important.
- Use together with visible loading copy whenever the operation is not obvious from context.

## When not to use

- Do not use for determinate progress when a real progress value exists; design a progress indicator first.
- Do not use multiple spinners for one logical operation.
- Do not use spinner alone for long-running jobs; keep job status text or badge visible.
- Do not animate decorative brand moments.

## Anatomy

| Part    | Required | Rules                                                              |
| ------- | -------- | ------------------------------------------------------------------ |
| `Arc`   | yes      | Token-sized circular arc with open gap; rotates in implementation. |
| `Frame` | yes      | Exact square bounds; no extra decoration.                          |

## Variants

| Variant | Use                   | Notes                                     |
| ------- | --------------------- | ----------------------------------------- |
| `SM`    | Inline/button loading | Matches accepted button spinner geometry. |
| `MD`    | Section loading       | Default standalone size.                  |
| `LG`    | Panel-level loading   | Use sparingly for larger content areas.   |

## States

| State       | Visual/behavior rules            | Notes                                      |
| ----------- | -------------------------------- | ------------------------------------------ |
| `Default`   | Visible rotating arc.            | Only meaningful state.                     |
| `Hover`     | Not applicable                   | Not interactive.                           |
| `Focus`     | Not applicable                   | Not focusable.                             |
| `Active`    | Not applicable                   | Not interactive.                           |
| `Selected`  | Not applicable                   | Not interactive.                           |
| `Disabled`  | Not applicable                   | Not interactive.                           |
| `Loading`   | This is the component's purpose. | Must be tied to real work.                 |
| `Error`     | Not applicable                   | Replace or supplement with error feedback. |
| `Empty`     | Not applicable                   | Spinner is not empty-state content.        |
| `Read-only` | Always read-only                 | Normal mode.                               |

## Content rules

Spinner itself has no text. Nearby loading copy should be a complete localized phrase such as `Loading matches…`. Do not use spinner as the only explanation for long operations. Use ellipsis consistently as part of translated copy, not concatenation.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property        | Semantic token                                       |
| --------------- | ---------------------------------------------------- |
| Arc color       | `--rt-color-status-info-text`                        |
| SM size         | `--rt-space-12`                                      |
| MD size         | `--rt-space-16`                                      |
| LG size         | `--rt-space-24`                                      |
| Motion duration | Not applicable — no accepted motion token exists yet |

## Accessibility

Spinner is visual supplementary feedback and should normally be hidden from assistive technology. The parent loading region must expose meaningful text/status semantics. Rotation must respect reduced-motion preferences: reduce or remove motion while preserving visible loading copy. Never use spinner movement as the only signal that work is active.

## Examples

- Small spinner inside a loading button.
- Table loading row with `Loading matches…` copy.
- Large spinner centered in a report panel while analysis content loads.
- Accepted review: `28:1982` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-1982

## Dependencies

No assets or external services. Implementation uses CSS/SVG geometry or equivalent token-sized rendering. Reduced-motion behavior depends on platform media query support.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 2 design accepted before M4 views |
