# Modal usage rules

## Metadata

- Component: `Modal`
- Figma node: `28:2274` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2274
- Status: `accepted`
- Accepted on: `2026-12-20` within `28:2303`
- Related views: `/matches`, `/reports/:matchId`
- Related components: `Button`, `Panel`, `Input`

## Purpose

Modal focuses the user on a short decision or focused detail without leaving the current product context. It is interruptive by design and therefore reserved for tasks that benefit from explicit attention.

## When to use

- Confirm costly or broad actions such as `Sync all`.
- Confirm queueing analysis when the consequence needs explicit acknowledgement.
- Show focused moment detail while preserving report context.
- Compose with the scrim overlay so background content is visually and interactionally inert.

## When not to use

- Do not use for routine status feedback; use `Toast`.
- Do not use for long multi-step forms or dense report content.
- Do not stack multiple modals.
- Do not use a modal when inline validation or inline detail can solve the problem.

## Anatomy

| Part           | Required | Rules                                                                                                                                                                                                                                                                                        |
| -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Scrim`        | yes      | Overlay token; separates dialog from inert background.                                                                                                                                                                                                                                       |
| `Dialog`       | yes      | Raised surface, border, radius, compact padding. Width is fixed by variant (`480` confirmation, `640` content); height is content-driven auto-layout. Accepted examples render `168` and `212` px high because of real accepted button geometry; do not hard-code earlier estimated heights. |
| `Header`       | yes      | Title plus close control.                                                                                                                                                                                                                                                                    |
| `Body/content` | yes      | Decision copy or focused detail.                                                                                                                                                                                                                                                             |
| `Actions`      | yes      | Right-aligned secondary/primary actions.                                                                                                                                                                                                                                                     |

## Variants

| Variant        | Use                                      | Notes                               |
| -------------- | ---------------------------------------- | ----------------------------------- |
| `Confirmation` | Short decision with explicit consequence | Example: queue analysis.            |
| `Content`      | Focused detail or moment breakdown       | Content remains concise and scoped. |

## States

| State       | Visual/behavior rules                               | Notes                                                                |
| ----------- | --------------------------------------------------- | -------------------------------------------------------------------- |
| `Default`   | Dialog open above scrim.                            | Accepted static design.                                              |
| `Hover`     | Handled by composed buttons.                        | Dialog container does not hover.                                     |
| `Focus`     | Focus trapped inside dialog; visible control focus. | Initial focus follows implementation pattern.                        |
| `Active`    | Handled by composed buttons.                        | No separate dialog state.                                            |
| `Selected`  | Not applicable                                      | Dialog is not a selection control.                                   |
| `Disabled`  | Actions may be disabled individually.               | Do not disable the whole dialog.                                     |
| `Loading`   | Action button may enter loading state.              | Keep dialog open unless operation completion closes it deliberately. |
| `Error`     | Inline error content may appear in dialog.          | Do not replace dialog with a toast if user input is required.        |
| `Empty`     | Not applicable                                      | Do not open empty modals.                                            |
| `Read-only` | Content modal may be read-only                      | Close action remains active.                                         |

## Content rules

Titles are short questions or noun phrases such as `Queue analysis?` and `Moment details`. Body copy is concise and specific. Action labels are explicit: use `Queue analysis` rather than generic `OK` when confirming. Close copy may be `Close`; icon-only close still requires accessible name. Do not concatenate copy.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property         | Semantic token                                            |
| ---------------- | --------------------------------------------------------- |
| Scrim            | `--rt-color-overlay-scrim`                                |
| Dialog fill      | `--rt-color-surface-raised`                               |
| Dialog border    | `--rt-color-border-default`                               |
| Radius           | `--rt-radius-md`                                          |
| Padding          | `--rt-space-24`                                           |
| Section gap      | `--rt-space-16`                                           |
| Content gap      | `--rt-space-4`                                            |
| Action gap       | `--rt-space-8`                                            |
| Title text       | `--rt-color-text-primary`                                 |
| Body text        | `--rt-color-text-secondary`                               |
| Metadata text    | `--rt-color-text-muted`                                   |
| Focus ring       | `--rt-color-focus-ring`                                   |
| Border width     | `--rt-border-width-default`                               |
| Title typography | `--rt-font-size-md`, `--rt-font-line-height-md`, semibold |
| Body typography  | `--rt-font-size-sm`, `--rt-font-line-height-sm`           |

## Accessibility

Use dialog semantics and an accessible name tied to the visible title. Trap focus while open, return focus to the invoking control on close, and make background content inert. Escape closes only when cancellation is safe; destructive or irreversible flows may require explicit action. Icon-only close requires an accessible name such as `Close dialog`. Do not auto-focus destructive primary action by default. Screen readers must receive enough context to understand the decision.

## Examples

- `Sync all` confirmation before a costly synchronization.
- `Queue analysis?` confirmation with `Cancel` and `Queue analysis`.
- Moment details content modal with metadata and `Open replay` action.
- Accepted review: `28:2303` — https://www.figma.com/design/l34FZ4ZhQpkOc172pkcjfs/Rifter?node-id=28-2303

## Dependencies

Composes accepted `Button` variants for close, secondary, and primary actions. May contain content structured like `Panel` but should not nest a full panel unless visually justified. No image or icon font dependency.

## Change log

| Date       | Change              | Reason                                  |
| ---------- | ------------------- | --------------------------------------- |
| 2026-12-20 | Initial usage rules | Batch 3 design accepted before M4 views |
