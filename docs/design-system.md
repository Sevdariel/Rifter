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
6. Token generation will be a manual local sync through the Figma bridge. Generated token artifacts will be committed so builds and CI do not depend on the plugin.

## M4 product constraints

- English copy first, implemented with Angular built-in compile-time i18n from the start.
- A future language switch navigates or reloads to the same route in the selected locale; it is not a runtime in-place swap.
- Web desktop `1440x900` is the only formally accepted viewport in M4.
- Product routes are `/matches` and `/reports/:matchId`; `/dev` remains a diagnostic harness.
- The match list keeps sync and analysis actions while gaining player-facing match context.
- The report view emphasizes coaching readability through a priority moment and moment panels; raw JSON remains dev-only.
- Champion icons use versioned Data Dragon assets with text fallbacks and required Riot legal notice.
- Motion is functional only: subtle hover/focus transitions, loading feedback, and reduced-motion support.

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

The machine-readable Figma readback snapshot for the token generation pipeline is `packages/design-tokens/fixtures/figma-variable-inventory.json`. It is curated sync evidence, not the generated public token contract; Figma-variable ingestion and generated artifact sync remain the separate #29 scope.

## Component usage rules

Component usage rules live in `docs/design/components/`. They are product documentation, not optional notes: a component without completed usage rules is not implementation-ready. Completed means every template section is filled or marked `Not applicable` with a reason, with no template placeholders left.

## Technical notes

- Figma file: `Rifter` (`l34FZ4ZhQpkOc172pkcjfs`).
- Design-system page: `1:2`; views page: `0:1`.
- Token model: primitive scales plus semantic aliases. Dark mode ships first, but the variable structure must not block future modes.
- Spacing uses a 4 px base scale. Typography is compact and data-oriented, with body text defaulting to 14 px.
- Components are custom Angular components in `packages/ui`; no component library.
- Visual references for design work are captured through `.devin/skills/capture-refs/SKILL.md`; reference screenshots show functionality and inventory, not a visual style to copy.
