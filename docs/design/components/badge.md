# Badge usage rules

## Metadata

- Component: `Badge`
- Figma node: `24:520` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-520
- Status: `accepted`
- Accepted on: `2026-12-20` within `24:298`
- Related views: `/matches`, `/reports/:matchId`
- Related components: `Table`, `Panel`, `Toast`

## Purpose

Badge communicates compact categorical status that the user must scan quickly: match data tier, analysis job status, match outcome, and coaching priority. It is informational, not an action.

## When to use

- Show `basic` or `full` data tier wherever match/report data completeness matters.
- Show analysis job state such as queued, running, succeeded, or failed.
- Show win/loss outcome in match rows or report context.
- Mark the highest-priority coaching moment.

## When not to use

- Do not use as a button or link.
- Do not use for long explanatory text; use body copy or helper text.
- Do not use color alone for critical meaning; keep explicit text in every badge.
- Do not invent additional severities before the token taxonomy supports them.

## Anatomy

| Part        | Required | Rules                                                   |
| ----------- | -------- | ------------------------------------------------------- |
| `Container` | yes      | Compact radius, token fill/border, fixed small padding. |
| `Label`     | yes      | Uppercase or short category text; never empty.          |

## Variants

| Variant           | Use                              | Notes                     |
| ----------------- | -------------------------------- | ------------------------- |
| `Tier / Basic`    | Match-V5-only data               | Neutral presentation.     |
| `Tier / Full`     | Parsed replay data available     | Blue info treatment.      |
| `Job / Queued`    | Job accepted but not started     | Neutral.                  |
| `Job / Running`   | Job currently processing         | Info treatment.           |
| `Job / Succeeded` | Job completed successfully       | Success treatment.        |
| `Job / Failed`    | Job failed                       | Error treatment.          |
| `Outcome / Win`   | Player team won                  | Success treatment.        |
| `Outcome / Loss`  | Player team lost                 | Error/negative treatment. |
| `Priority / Top`  | Highest-priority coaching moment | Gold important accent.    |

## States

| State       | Visual/behavior rules              | Notes                                                                         |
| ----------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| `Default`   | Static informational presentation. | Only meaningful visual state.                                                 |
| `Hover`     | Not applicable                     | Badge is not interactive.                                                     |
| `Focus`     | Not applicable                     | Badge is not focusable unless embedded in another control.                    |
| `Active`    | Not applicable                     | No activation behavior.                                                       |
| `Selected`  | Not applicable                     | Use table row or filter state for selection.                                  |
| `Disabled`  | Not applicable                     | Missing data is represented by omission or text fallback, not disabled badge. |
| `Loading`   | Not applicable                     | Use `Spinner` or skeleton in the parent component.                            |
| `Error`     | Error color variant only           | Still static.                                                                 |
| `Empty`     | Not applicable                     | Badge requires explicit label.                                                |
| `Read-only` | Always read-only                   | This is the normal mode.                                                      |

## Content rules

Use fixed product vocabulary: `basic`, `full`, `queued`, `running`, `succeeded`, `failed`, `win`, `loss`, and `top`. Prefer localized display text through translation keys rather than raw enum values. Do not truncate badge labels; if translation is long, use a compact approved translation.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property         | Semantic token                                  |
| ---------------- | ----------------------------------------------- |
| Neutral fill     | `--rt-color-surface-raised`                     |
| Info fill        | `--rt-color-status-info-fill`                   |
| Info text        | `--rt-color-status-info-text`                   |
| Success fill     | `--rt-color-status-success-fill`                |
| Success text     | `--rt-color-status-success-text`                |
| Error fill       | `--rt-color-status-error-fill`                  |
| Error text       | `--rt-color-status-error-text`                  |
| Important fill   | `--rt-color-status-important-fill`              |
| Important text   | `--rt-color-status-important-text`              |
| Neutral border   | `--rt-color-border-default`                     |
| Info border      | `--rt-color-status-info-border`                 |
| Success border   | `--rt-color-status-success-border`              |
| Error border     | `--rt-color-status-error-border`                |
| Important border | `--rt-color-status-important-border`            |
| Radius           | `--rt-radius-xs`                                |
| Border width     | `--rt-border-width-default`                     |
| Padding          | `--rt-space-4`, `--rt-space-8`                  |
| Typography       | `--rt-font-size-xs`, `--rt-font-line-height-xs` |

## Accessibility

Badge meaning must be available as text, not color alone. Badges normally remain outside keyboard order. When a badge explains data tier or job failure, nearby controls or details must expose enough context for screen-reader users. Contrast must remain readable against the parent surface. Do not animate badge color changes; update text and color together.

## Examples

- Match list row: outcome, data tier, and analysis status badges.
- Report header: data tier badge.
- Top priority moment: `top` priority badge.
- Accepted review: `24:298` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-298

## Dependencies

Requires job and tier data from the backend contract. If a value is unknown, render a text fallback or omit the badge; never guess a tier or job state.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 1 design accepted before M4 views |
