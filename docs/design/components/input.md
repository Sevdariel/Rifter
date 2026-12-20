# Input usage rules

## Metadata

- Component: `Input`
- Figma node: `28:2068` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2068
- Status: `accepted`
- Accepted on: `2026-12-20` within `28:1982`
- Related views: `/matches` filters, future report filters and forms
- Related components: `Button`, `Toast`

## Purpose

Input collects or selects user-supplied values with persistent label and helper/error guidance. The component covers text entry and selection while keeping validation state visible.

## When to use

- Enter a short text value such as a match ID or search term.
- Choose one value from a small fixed set, such as queue filter.
- Show helper text before validation and a specific error after failed validation.
- Use select-style input only when the accepted chevron/control behavior is implemented semantically.

## When not to use

- Do not use placeholder text as the only label.
- Do not use for long-form text; create a textarea design first if needed.
- Do not use for boolean choices; create checkbox/radio/switch designs first if needed.
- Do not use a disabled input merely to display data; use text.

## Anatomy

| Part               | Required    | Rules                                                    |
| ------------------ | ----------- | -------------------------------------------------------- |
| `Label`            | yes         | Persistent visible label tied to the control.            |
| `Control`          | yes         | 320 px wide specimen, compact height, token fill/stroke. |
| `Value`            | yes         | Placeholder, entered value, or selected value.           |
| `Select indicator` | conditional | Visible only for select type; functional affordance.     |
| `Helper`           | yes         | Neutral helper or specific error text.                   |

## Variants

| Variant  | Use                               | Notes                                  |
| -------- | --------------------------------- | -------------------------------------- |
| `Text`   | Free-form short input             | Example: match ID.                     |
| `Select` | One choice from predefined values | Chevron indicates popup/list behavior. |

## States

| State         | Visual/behavior rules                              | Notes                                   |
| ------------- | -------------------------------------------------- | --------------------------------------- |
| `Placeholder` | Muted value copy; control enabled.                 | Placeholder never replaces label.       |
| `Filled`      | Primary value text.                                | Applies to text and select.             |
| `Hover`       | Hover surface fill.                                | Pointer-only affordance.                |
| `Focus`       | Gold control border/focus treatment.               | Must be keyboard visible.               |
| `Disabled`    | Disabled fill/text and subtle border; no editing.  | Explain when cause is not obvious.      |
| `Error`       | Error border and red helper text.                  | Error text must be specific.            |
| `Default`     | Equivalent to enabled placeholder/filled baseline. | Not separate Figma state.               |
| `Active`      | Not applicable                                     | Input does not need pressed state.      |
| `Selected`    | Filled select value communicates selection.        | No separate visual state.               |
| `Loading`     | Not applicable                                     | Use parent-level spinner or skeleton.   |
| `Empty`       | Placeholder state covers empty value.              | No separate visual state.               |
| `Read-only`   | Not applicable in accepted matrix                  | Create a new accepted state before use. |

## Content rules

Labels are short nouns such as `Match ID` or `Queue`. Helper text is a complete localized sentence, for example `Paste a match ID.` Error text must explain the correction, for example `Enter a valid match ID.` Placeholder copy may be a format example but must not carry instructions required for use. Do not concatenate copy or validation messages.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property           | Semantic token                    |
| ------------------ | --------------------------------- |
| Control fill       | `--rt-color-control-fill`         |
| Control border     | `--rt-color-control-border`       |
| Focus border       | `--rt-color-control-border-focus` |
| Error border       | `--rt-color-control-border-error` |
| Hover fill         | `--rt-color-surface-hover`        |
| Disabled fill      | `--rt-color-action-disabled-fill` |
| Disabled border    | `--rt-color-border-subtle`        |
| Label text         | `--rt-color-text-secondary`       |
| Value text         | `--rt-color-text-primary`         |
| Placeholder text   | `--rt-color-text-muted`           |
| Disabled text      | `--rt-color-text-disabled`        |
| Error helper text  | `--rt-color-status-error-text`    |
| Helper text        | `--rt-color-text-muted`           |
| Radius             | `--rt-radius-sm`                  |
| Horizontal padding | `--rt-space-12`                   |
| Vertical padding   | `--rt-space-8`                    |
| Field gap          | `--rt-space-4`                    |
| Control gap        | `--rt-space-8`                    |
| Border width       | `--rt-border-width-default`       |

## Accessibility

Use native `label`, `input`, and `select` semantics whenever possible. Connect helper/error text through `aria-describedby`; set invalid state through native validation or `aria-invalid` only as needed. Error text must be announced when validation occurs. Focus must remain visible. Disabled controls use native disabled behavior. Select popup behavior must preserve keyboard operation, typeahead, Escape behavior, and focus return.

## Examples

- Match ID entry with helper `Paste a match ID.`
- Queue filter with placeholder `Select queue` and filled value `Ranked Solo`.
- Validation error `Enter a valid match ID.`
- Accepted review: `28:1982` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-1982

## Dependencies

No external assets. The select variant depends on implementation-level popup semantics; if a native select cannot reproduce the visual design closely enough, the custom select behavior must be separately reviewed for accessibility.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 2 design accepted before M4 views |
