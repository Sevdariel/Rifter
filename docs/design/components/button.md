# Button usage rules

## Metadata

- Component: `Button`
- Figma node: `24:492` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-492
- Status: `accepted`
- Accepted on: `2026-12-20` within `24:298`
- Related views: `/matches`, `/reports/:matchId`, modal actions, toast actions
- Related components: `Spinner`, `Modal`, `Toast`, `Table`

## Purpose

Button triggers an immediate user action or confirms a decision. It communicates action importance through variant while keeping destructive and loading states visually unambiguous.

## When to use

- Start or queue analysis for a match.
- Refresh or synchronize match data.
- Confirm or cancel a modal decision.
- Retry a recoverable failed operation.
- Navigate only when the control is implemented as a semantic link styled consistently with the product action pattern.

## When not to use

- Do not use for passive metadata; use text or `Badge`.
- Do not use multiple primary buttons in one action group; use one primary action plus secondary or ghost actions.
- Do not use destructive variant for ordinary loss/error metadata; use `Badge` or status text.
- Do not use a disabled button when the user needs an explanation and no contextual hint can be provided; use enabled validation or helper text instead.

## Anatomy

| Part                | Required    | Rules                                                           |
| ------------------- | ----------- | --------------------------------------------------------------- |
| `Label`             | yes         | Short imperative or action noun; centered horizontally.         |
| `Container`         | yes         | Token-bound fill, stroke, radius, and padding.                  |
| `Loading indicator` | conditional | Visible only in loading state; uses the small spinner geometry. |

## Variants

| Variant       | Use                                     | Notes                                                  |
| ------------- | --------------------------------------- | ------------------------------------------------------ |
| `Primary`     | Main forward action                     | Gold fill; one per local action group.                 |
| `Secondary`   | Alternative or cancel action            | Neutral fill with border.                              |
| `Ghost`       | Low-emphasis inline or icon-only action | No fill; use sparingly and provide accessible naming.  |
| `Destructive` | Irreversible or negative action         | Red fill; confirmation is required for costly actions. |
| `SM`          | Dense rows and compact chrome           | Used in tables, toasts, and modal close controls.      |
| `MD`          | Default action                          | Used in page actions and modal footer actions.         |

## States

| State       | Visual/behavior rules                               | Notes                                                          |
| ----------- | --------------------------------------------------- | -------------------------------------------------------------- |
| `Default`   | Enabled and interactive.                            | Baseline variant appearance.                                   |
| `Hover`     | Hover fill or subtle background change.             | Pointer-only affordance.                                       |
| `Focus`     | Accepted gold focus ring token.                     | Must be visible for keyboard users.                            |
| `Active`    | Pressed fill.                                       | Short-lived pressed state.                                     |
| `Disabled`  | Disabled fill/text; no activation.                  | Explain cause nearby when non-obvious.                         |
| `Loading`   | Spinner visible, loading label, activation blocked. | Preserve layout as much as possible.                           |
| `Selected`  | Not applicable                                      | Button is an action, not a selection control.                  |
| `Error`     | Not applicable                                      | Errors belong to forms, toast, or status text.                 |
| `Empty`     | Not applicable                                      | Button always requires a label or accessible name.             |
| `Read-only` | Not applicable                                      | Use disabled only when interaction is temporarily unavailable. |

## Content rules

Use sentence-case imperative labels such as `Sync recent`, `Analyze`, `Cancel`, or `Queue analysis`. Keep labels to one or two words where possible. Do not concatenate user-facing copy; provide complete translation keys. Loading copy may be `Loading` only when the original action remains clear from context.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property            | Semantic token                                                   |
| ------------------- | ---------------------------------------------------------------- |
| Primary fill        | `--rt-color-action-primary-fill`                                 |
| Primary hover fill  | `--rt-color-action-primary-fill-hover`                           |
| Primary active fill | `--rt-color-action-primary-fill-active`                          |
| Neutral fill        | `--rt-color-action-neutral-fill`                                 |
| Neutral hover fill  | `--rt-color-action-neutral-fill-hover`                           |
| Subtle hover fill   | `--rt-color-action-subtle-fill-hover`                            |
| Destructive fill    | `--rt-color-action-destructive-fill`                             |
| Disabled fill       | `--rt-color-action-disabled-fill`                                |
| Primary text        | `--rt-color-action-primary-text`                                 |
| Link text           | `--rt-color-text-link`                                           |
| Disabled text       | `--rt-color-action-disabled-text`                                |
| Border              | `--rt-color-border-default`                                      |
| Focus ring          | `--rt-color-focus-ring`                                          |
| Radius              | `--rt-radius-sm`                                                 |
| Border width        | `--rt-border-width-default`                                      |
| Horizontal padding  | `--rt-space-12` or `--rt-space-16`                               |
| Vertical padding    | `--rt-space-4` or `--rt-space-8`                                 |
| Gap                 | `--rt-space-8`                                                   |
| Typography          | `--rt-font-size-sm`, `--rt-font-line-height-sm`, semibold weight |

## Accessibility

Use native `button` semantics unless the control navigates, in which case use a native link. Icon-only buttons require an accessible name. Keyboard focus must be visible and focus order must follow visual order. Do not remove focus after activation unless the action opens a dialog and focus moves intentionally into it. Loading buttons must prevent duplicate submission and expose busy/disabled state. Hit targets should remain at least the accepted rendered control size; do not shrink ghost controls below the Figma size.

## Examples

- Match list page actions: `Sync recent`, `Sync all`, `Refresh`.
- Match row actions: `Analyze`, `Report`.
- Confirmation modal: secondary `Cancel`, primary `Queue analysis`.
- Error toast: secondary SM `Retry`, secondary SM dismiss `×` with accessible name `Dismiss notification`.
- Accepted review: `24:298` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-298

## Dependencies

Depends on the `Spinner` geometry for loading state. Modal and toast compose accepted button variants. No external assets or services are required.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 1 design accepted before M4 views |
