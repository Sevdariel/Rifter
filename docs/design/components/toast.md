# Toast usage rules

## Metadata

- Component: `Toast`
- Figma node: `28:2302` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2302
- Status: `accepted`
- Accepted on: `2026-12-20` within `28:2303`
- Related views: `/matches`, `/reports/:matchId`
- Related components: `Button`, `Badge`, `Spinner`

## Purpose

Toast delivers transient system feedback after an operation without moving the user away from their current task. Type is carried by explicit text plus color, never color alone.

## When to use

- Confirm that synchronization or analysis completed.
- Explain that analysis failed and offer a recoverable retry.
- Provide concise informational feedback that does not require immediate action.
- Notify while preserving current page context.

## When not to use

- Do not use for blocking decisions; use `Modal`.
- Do not use for form validation tied to a field; use input error text.
- Do not queue unlimited toasts or use them for high-frequency events.
- Do not auto-hide errors or toasts containing actions.

## Anatomy

| Part        | Required    | Rules                                                                         |
| ----------- | ----------- | ----------------------------------------------------------------------------- |
| `Container` | yes         | Status fill/border, medium radius, compact horizontal layout.                 |
| `Title`     | yes         | Explicit type label: Info, Success, or Error.                                 |
| `Message`   | yes         | One concise sentence.                                                         |
| `Action`    | conditional | Retry only for a recoverable error; uses secondary SM button.                 |
| `Dismiss`   | yes         | Always available because notifications may persist; uses secondary SM button. |

## Variants

| Variant   | Use                     | Notes                               |
| --------- | ----------------------- | ----------------------------------- |
| `Info`    | Neutral system feedback | Example: sync already up to date.   |
| `Success` | Completed operation     | Example: report ready.              |
| `Error`   | Failed operation        | May include retry when recoverable. |

## States

| State       | Visual/behavior rules                               | Notes                                          |
| ----------- | --------------------------------------------------- | ---------------------------------------------- |
| `Default`   | Visible notification.                               | Accepted static design.                        |
| `Hover`     | Handled by composed buttons.                        | Container itself is passive.                   |
| `Focus`     | Focus visible on action/dismiss controls.           | Toast container does not steal focus.          |
| `Active`    | Handled by composed buttons.                        | No separate container state.                   |
| `Selected`  | Not applicable                                      | Toast is not a selection control.              |
| `Disabled`  | Actions may be disabled while retry is in progress. | Dismiss should remain available unless unsafe. |
| `Loading`   | Retry action may enter loading state.               | Keep original error context visible.           |
| `Error`     | Error variant.                                      | Does not auto-hide.                            |
| `Empty`     | Not applicable                                      | Toast requires title and message.              |
| `Read-only` | Info/success may have no action                     | Dismiss remains interactive.                   |

## Content rules

Use explicit type titles `Info`, `Success`, and `Error` unless localized equivalents are provided. Messages are one concise sentence, for example `Report ready.` Avoid technical internal details in primary copy. Retry copy is `Retry`. Dismiss icon copy may render as `×`, but its accessible name is a complete localized string such as `Dismiss notification`. Do not concatenate messages.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property           | Semantic token                                  |
| ------------------ | ----------------------------------------------- |
| Info fill          | `--rt-color-status-info-fill`                   |
| Info border        | `--rt-color-status-info-border`                 |
| Info title text    | `--rt-color-status-info-text`                   |
| Success fill       | `--rt-color-status-success-fill`                |
| Success border     | `--rt-color-status-success-border`              |
| Success title text | `--rt-color-status-success-text`                |
| Error fill         | `--rt-color-status-error-fill`                  |
| Error border       | `--rt-color-status-error-border`                |
| Error title text   | `--rt-color-status-error-text`                  |
| Message text       | `--rt-color-text-primary`                       |
| Radius             | `--rt-radius-md`                                |
| Padding            | `--rt-space-12`                                 |
| Content gap        | `--rt-space-4`                                  |
| Item gap           | `--rt-space-12`                                 |
| Border width       | `--rt-border-width-default`                     |
| Typography         | `--rt-font-size-sm`, `--rt-font-line-height-sm` |

## Accessibility

Use an appropriate live region or status/alert pattern based on urgency. Do not move focus automatically into a toast. Error and actionable toasts must not auto-hide. Dismiss and retry controls require meaningful accessible names that include context when multiple toasts can exist. Type meaning must be explicit in text. Motion for entry/exit must be subtle and respect reduced motion.

## Examples

- Info: `Match sync is already up to date.`
- Success: `Report ready.`
- Error: `Analysis failed.` with `Retry` and dismiss.
- Accepted review: `28:2303` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2303

## Dependencies

Composes the accepted secondary SM `Button` variant for retry and dismiss. Depends on application-level notification queue behavior; that behavior must limit duplication and preserve error visibility.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 3 design accepted before M4 views |
