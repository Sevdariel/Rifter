# Table usage rules

## Metadata

- Component: `Table`
- Figma node: `24:968` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-968
- Status: `accepted`
- Accepted on: `2026-12-20` within `24:298`
- Related views: `/matches`, future report metadata lists
- Related components: `Badge`, `Button`, `Spinner`

## Purpose

Table presents dense match or analysis data in scanable rows while preserving row-level actions and state. The accepted match-list table is optimized for comparison, not marketing-style card layouts.

## When to use

- Show repeated structured records with the same columns.
- Compare match metadata, outcome, data tier, and job status.
- Provide row-level actions such as `Analyze` or `Report`.
- Communicate loading, empty, hover, and selected row state.

## When not to use

- Do not use for long-form coaching explanations; use `Panel`.
- Do not use when only one isolated object is shown; use a detail layout or `Panel`.
- Do not overload cells with multiple unrelated actions or long paragraphs.
- Do not use horizontal scrolling as the primary solution for the accepted desktop viewport.

## Anatomy

| Part             | Required    | Rules                                                            |
| ---------------- | ----------- | ---------------------------------------------------------------- |
| `Container`      | yes         | Panel surface, subtle border, medium radius, clipped rows.       |
| `Header`         | yes         | Muted uppercase-style metadata labels; bottom border.            |
| `Row`            | yes         | Compact fixed-height scan row; bottom divider except final row.  |
| `Cell`           | yes         | Column width is stable; content aligned by data type and action. |
| `Status content` | conditional | Badges, mono metadata, action buttons, skeletons, or empty copy. |

## Variants

| Variant        | Use                                   | Notes                                    |
| -------------- | ------------------------------------- | ---------------------------------------- |
| `Populated`    | One or more data rows                 | Default table state.                     |
| `Row hover`    | Documentation of row hover affordance | Same data structure.                     |
| `Row selected` | Documentation of selected row         | Blue selected surface/outline treatment. |
| `Empty`        | No records available                  | Explains how to populate.                |
| `Loading`      | Initial or refresh loading            | Status row plus skeleton rows.           |

## States

| State       | Visual/behavior rules                                                                    | Notes                                                                      |
| ----------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Default`   | Rows use transparent/panel background.                                                   | Baseline.                                                                  |
| `Hover`     | Row uses hover surface.                                                                  | Does not change data.                                                      |
| `Focus`     | Focus belongs to interactive cell content, not whole row unless row itself is a control. | Must remain visible.                                                       |
| `Active`    | Not applicable                                                                           | Rows are not pressed as a group in M4.                                     |
| `Selected`  | Selected row uses selected surface and clear blue perimeter.                             | Selection is independent of hover.                                         |
| `Disabled`  | Row actions may be disabled individually.                                                | Whole row remains readable.                                                |
| `Loading`   | Spinner/status copy plus skeleton rows.                                                  | Preserve table geometry where possible.                                    |
| `Error`     | Not applicable in accepted table matrix                                                  | Use toast or inline page feedback.                                         |
| `Empty`     | Empty title and explanatory body copy.                                                   | Include the next useful action in the view, not inside passive table text. |
| `Read-only` | Data cells are read-only                                                                 | Actions remain interactive.                                                |

## Content rules

Use concise column labels such as `Match`, `Outcome`, `Queue`, `Played`, `Duration`, `Tier`, `Job`, and `Actions`. Match IDs, timestamps, and durations use mono typography. Do not concatenate user-facing copy. Empty copy must be complete sentences and localized as complete strings. Raw internal diagnostics stay out of primary cells.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property                | Semantic token                                                  |
| ----------------------- | --------------------------------------------------------------- |
| Container fill          | `--rt-color-surface-panel`                                      |
| Header fill             | `--rt-color-surface-raised`                                     |
| Hover row fill          | `--rt-color-surface-hover`                                      |
| Selected row fill       | `--rt-color-surface-selected`                                   |
| Container border        | `--rt-color-border-subtle`                                      |
| Header border           | `--rt-color-border-default`                                     |
| Row divider             | `--rt-color-border-subtle`                                      |
| Primary data text       | `--rt-color-text-primary`                                       |
| Secondary data text     | `--rt-color-text-secondary`                                     |
| Header text             | `--rt-color-text-muted`                                         |
| Loading text            | `--rt-color-status-info-text`                                   |
| Skeleton fill           | `--rt-color-surface-raised`                                     |
| Radius                  | `--rt-radius-md`                                                |
| Cell horizontal padding | `--rt-space-12`                                                 |
| Cell vertical padding   | `--rt-space-8`                                                  |
| Empty spacing           | `--rt-space-32`                                                 |
| Typography              | `--rt-font-size-xs`, `--rt-font-size-sm`, matching line heights |

## Accessibility

Use semantic table markup when the data is tabular. Header cells need appropriate scope. Row action buttons need distinct accessible names that include row context, for example `Analyze match EUN1_0000000000`, supplied as one localized string with parameters. Do not make the entire row focusable in addition to buttons unless there is exactly one row action and a clear keyboard pattern. Loading and empty states must be announced by appropriate status semantics without stealing focus.

## Examples

- `/matches` match list with outcome, tier, job, `Analyze`, and `Report` actions.
- Loading match list with `Loading matches…` and skeleton rows.
- Empty match list with `No matches yet` and sync guidance.
- Accepted review: `24:298` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=24-298

## Dependencies

Depends on `Badge` for outcome/tier/job status, `Button` for actions, and `Spinner` geometry for loading feedback. Match data comes from the backend contract; missing enriched fields must render explicit fallbacks rather than blank ambiguous cells.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 1 design accepted before M4 views |
