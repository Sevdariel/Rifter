# Component usage rules

Copy this template to `docs/design/components/<component-name>.md` before implementing a design-system element, replace `Component` in the heading with the component name, and keep the document current when the element changes. Fill every section. If a section does not apply, write `Not applicable` and the reason; do not delete the section.

## Metadata

- Component: `<name>`
- Figma node: `<node-id>` — `<url>`
- Status: `draft | accepted | implemented | deprecated`
- Accepted on: `<date or not accepted>`
- Related views: `<views using this component>`
- Related components: `<dependencies or composed components>`

## Purpose

Describe the user problem this component solves and the product meaning it carries. Focus on outcomes, not styling.

## When to use

List approved use cases. Include concrete product examples where possible.

## When not to use

List misuse cases and the preferred alternative component or pattern.

## Anatomy

| Part     | Required   | Rules                                            |
| -------- | ---------- | ------------------------------------------------ |
| `<part>` | `<yes/no>` | `<content, sizing, ordering, or behavior rules>` |

## Variants

| Variant     | Use                | Notes                        |
| ----------- | ------------------ | ---------------------------- |
| `<variant>` | `<when to use it>` | `<constraints and examples>` |

## States

Document every meaningful state, including default, hover, focus-visible, active, selected, disabled, loading, error, empty, and read-only states. Mark states that do not apply as `Not applicable` with a reason.

| State     | Visual/behavior rules | Notes          |
| --------- | --------------------- | -------------- |
| `<state>` | `<rules>`             | `<edge cases>` |

## Content rules

Define labels, punctuation, capitalization, empty text, error text, truncation, and localization constraints. Do not concatenate user-facing copy in implementation.

## Token usage

Implementation must use generated semantic tokens. Do not hard-code raw color, spacing, radius, typography, shadow, or motion values.

| Property     | Semantic token | Notes                       |
| ------------ | -------------- | --------------------------- |
| `<property>` | `<token-name>` | `<usage or fallback notes>` |

## Accessibility

Cover keyboard interaction, focus order and visibility, screen-reader naming, ARIA roles/attributes only when needed, contrast expectations, hit target sizing, motion reduction, and error announcement behavior.

## Examples

Show approved compositions and product use cases. Reference accepted Figma nodes and, after implementation, the shared UI component or view using it.

## Dependencies

List dependent components, icons, static assets, data requirements, and external services. State fallback behavior when optional data or assets are unavailable.

## Change log

Record meaningful usage-rule changes after the initial version. Figma visual changes still require the design-acceptance gate.

| Date     | Change     | Reason     |
| -------- | ---------- | ---------- |
| `<date>` | `<change>` | `<reason>` |
