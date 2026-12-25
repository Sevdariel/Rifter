# Design system

## Purpose

The Rifter design system keeps the coaching product visually consistent, readable, and implementation-ready. Figma is the design source of truth: variables become design tokens, custom components become shared Angular primitives, and accepted view designs become product UI.

The current direction is a starting point, not a permanent brand freeze: modern minimal **Hextech-inspired** dark UI. Deep navy dominates, antique gold marks primary actions and important accents, red is reserved for negative/error/loss/destructive meaning, and muted teal/green is reserved for success. League of Legends influence comes through restrained geometry, color, spacing, and game data — not copied assets, decorative clutter, generated illustrations, or glow-heavy generic AI decoration.

## Usage workflow

1. Design tokens are created as Figma Variables on the design-system page `1:2` before components use them.
2. Every design-system element is designed on page `1:2`, reviewed visually, and explicitly accepted by the user before use in a view.
3. Before implementation, every element has completed usage rules at `docs/design/components/<component>.md`, created from `docs/design/component-usage-rules.template.md`.
4. Views are designed on page `0:1` only from accepted design-system elements and are explicitly accepted by the user before implementation.
5. Acceptance is recorded in `docs/design/acceptance.md`; reviewers and agents never accept designs.
6. Token generation is a manual local sync through the Figma bridge. Generated token artifacts are committed so builds and CI do not depend on the plugin.

## M4 product constraints

- English copy first, implemented with Angular built-in compile-time i18n from the start.
- A future language switch navigates or reloads to the same route in the selected locale; it is not a runtime in-place swap.
- Web desktop `1440x900` is the only formally accepted viewport in M4.
- Product routes are `/matches` and `/reports/:matchId`; `/dev` remains a hidden diagnostic harness outside product navigation.
- The match list keeps sync and analysis actions while gaining player-facing match context.
- The report view emphasizes coaching readability through a priority moment and moment panels; raw JSON remains dev-only.
- Champion icons use versioned Data Dragon assets with text fallbacks and required Riot legal notice.
- Motion is functional only: subtle hover/focus transitions, loading feedback, and reduced-motion support.

## Angular components

`@rifter/ui` exports Button, Badge, Navigation (and NavigationItem), Table,
Input, Select (and the `SelectOption` type), Panel, Spinner, Modal, and Toast. The web app loads
`@rifter/design-tokens/tokens.css` and `@rifter/ui/src/controls` in its global
stylesheet; the latter supplies styles for projected table cells and rows.
Input and Select own their native controls, label associations and error messages.
Pass their values with `[(value)]` and provide Select options as data. NavigationItem
uses a `label` input on the native link. Panel supplies a consistent optional title
and subtitle; project only its body content. See the
[component usage rules](design/components/README.md).

## Token taxonomy

Accepted foundations node: `8:119` (`Foundations / Tokens`) on design-system page `1:2`. The accepted taxonomy contains 111 variables in six Figma Variable collections:

| Collection                | Mode      | Count | Role                                                                            |
| ------------------------- | --------- | ----- | ------------------------------------------------------------------------------- |
| `Rifter Color Primitives` | `Value`   | 27    | Raw navy, gold, teal, red, and blue scales.                                     |
| `Rifter Color Semantic`   | `Dark`    | 50    | Mode-aware text, surface, action, control, border, status, and overlay aliases. |
| `Rifter Typography`       | `Default` | 17    | Inter/JetBrains Mono families, size scale, line heights, and weights.           |
| `Rifter Spacing`          | `Default` | 11    | 4 px base scale from 0 through 64.                                              |
| `Rifter Radii`            | `Default` | 4     | Radius scale 0, 2, 4, and 8.                                                    |
| `Rifter Borders`          | `Default` | 2     | Border widths 0 and the standard 1 px hairline.                                 |

Color modes are independent from future spacing or typography density modes. Light mode is intentionally not designed yet; adding it later means adding a mode and remapping values in `Rifter Color Semantic`, not restructuring components. The standard 1 px border is an explicit design-token exception to the even-value CSS preference because it is a hairline stroke, not layout spacing.

The machine-readable Figma readback snapshot for the token generation pipeline is `packages/design-tokens/fixtures/figma-variable-inventory.json`. It is curated sync evidence and the canonical input to codegen; it is not itself the public consumer contract.

## Token generation pipeline

The pipeline is `fixture -> validated canonical tokens -> generated artifacts`:

- `packages/design-tokens/tokens.css` is the committed CSS artifact. It exposes primitive and semantic custom properties under one `:root` block.
- `packages/design-tokens/src/tokens.ts` is the committed typed TypeScript artifact. It exposes the nested `tokens` object through `@rifter/design-tokens`.
- Semantic aliases are resolved to concrete values in both artifacts. Generated output must not contain `var()` alias chains; TypeScript consumers need concrete values and dark mode is the only emitted mode.
- Semantic tokens are the consumer API. Primitive color tokens are exposed for audit, data visualization, and future semantic additions; component styles should not use primitives directly when a semantic token exists.
- Font sizes, line heights, spacing, radii, and border widths emit `px` strings. Font weights emit numbers. Font families emit their exact Figma strings without invented fallbacks.
- CSS names use the `--rt-` prefix, for example `--rt-color-text-primary`, `--rt-font-size-sm`, `--rt-space-16`, and `--rt-border-width-default`. TypeScript uses semantic paths such as `tokens.color.text.primary`, `tokens.typography.fontSize.sm`, `tokens.spacing[16]`, and `tokens.borderWidth.default`.
- The model preserves variable modes, but generation emits each collection's default mode only. No light-mode values exist yet and none are invented.
- `packages/design-tokens/src/taxonomy-manifest.ts` is the curated completeness contract for the accepted taxonomy. It prevents filtered or partial bridge captures from overwriting artifacts. New variables may be added; removals or renames intentionally fail until the manifest is updated in the same reviewed taxonomy change.

Regenerate or verify artifacts from the committed fixture:

```bash
pnpm -C packages/design-tokens generate
pnpm -C packages/design-tokens generate:check
```

Refreshing from Figma remains manual and local:

1. Connect the Figma plugin/bridge and capture the complete `figma_get_local_variables` JSON payload into gitignored `.devin/tmp/`.
2. Run `pnpm -C packages/design-tokens generate -- --input ../../.devin/tmp/<capture>.json --write-fixture` from the repository root. The input path is resolved from `packages/design-tokens` when the script runs through `pnpm -C`.
3. Review the fixture and generated-artifact diffs before commit. Raw bridge transport metadata is normalized away; invalid, truncated, inconsistent, or unsafe input fails closed.
4. Never make CI call Figma, the plugin, or the bridge. CI verifies the committed fixture and artifacts through normal package tests.

## Component usage rules

Component usage rules live in `docs/design/components/`. They are product documentation, not optional notes: a component without completed usage rules is not implementation-ready. Completed means every template section is filled or marked `Not applicable` with a reason, with no template placeholders left.

## Accepted component inventory

The M4 component inventory is accepted on the design-system page and documented through the component usage-rules index:

| Acceptance node                    | Contents                         | Masters   |
| ---------------------------------- | -------------------------------- | --------- |
| `24:298` (`Components / Batch 1`)  | Button, Badge, Navigation, Table | `24:299`  |
| `28:1982` (`Components / Batch 2`) | Input, Panel, Spinner            | `28:1983` |
| `28:2303` (`Components / Batch 3`) | Modal, Toast                     | `28:1983` |

Component implementation uses the component-set nodes linked from `docs/design/components/README.md`; acceptance remains recorded against the reviewed batch nodes in `docs/design/acceptance.md`. Modal measurements must use the real accepted button dimensions: stroked secondary buttons render slightly taller than unstroked primary/ghost buttons, so implemented action rows align to the actual controls rather than the earlier estimated dialog heights.

## Technical notes

- Figma file: `Rifter` (`l34FZ4ZhQpkOc172pkcjfs`).
- Design-system page: `1:2`; views page: `0:1`.
- Token model: primitive scales plus semantic aliases. Dark mode ships first, but the variable structure must not block future modes.
- Spacing uses a 4 px base scale. Typography is compact and data-oriented, with body text defaulting to 14 px.
- Components are custom Angular components in `packages/ui`; no component library.
- Visual references for design work are captured through `.devin/skills/capture-refs/SKILL.md`; reference screenshots show functionality and inventory, not a visual style to copy.
