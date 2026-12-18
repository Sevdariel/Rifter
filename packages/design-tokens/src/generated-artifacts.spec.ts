import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { renderTokensCss, renderTokensTs } from './codegen.js';
import { normalizeInventory, parseInventoryJson } from './figma-inventory.js';
import { buildCanonicalTokens } from './token-model.js';

const inventory = normalizeInventory(
  parseInventoryJson(readFileSync(new URL('../fixtures/figma-variable-inventory.json', import.meta.url), 'utf8')),
);
const canonicalTokens = buildCanonicalTokens(inventory);
const committedCss = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const committedTs = readFileSync(new URL('./tokens.ts', import.meta.url), 'utf8');

describe('committed generated token artifacts', () => {
  it('tokens.css exactly matches regeneration from the committed fixture', () => {
    expect(committedCss).toBe(renderTokensCss(canonicalTokens));
  });

  it('src/tokens.ts exactly matches regeneration from the committed fixture', () => {
    expect(committedTs).toBe(renderTokensTs(canonicalTokens));
  });

  it('exposes one custom property per accepted variable', () => {
    expect(committedCss.match(/^ {2}--rt-/gm)).toHaveLength(111);
  });

  it('uses one root block and concrete resolved values rather than aliases', () => {
    expect(committedCss.match(/^:root \{/gm)).toHaveLength(1);
    expect(committedCss).not.toContain('var(');
    expect(committedTs).not.toContain('var(');
  });

  it('preserves accepted collection counts in the canonical inventory', () => {
    const counts = new Map<string, number>();
    for (const variable of inventory.variables) {
      const collection = inventory.collections.find((candidate) => candidate.id === variable.collectionId);
      if (!collection) throw new Error(`missing collection for ${variable.name}`);
      counts.set(collection.name, (counts.get(collection.name) ?? 0) + 1);
    }
    expect(Object.fromEntries(counts)).toEqual({
      'Rifter Color Primitives': 27,
      'Rifter Color Semantic': 50,
      'Rifter Typography': 17,
      'Rifter Spacing': 11,
      'Rifter Radii': 4,
      'Rifter Borders': 2,
    });
  });
});
