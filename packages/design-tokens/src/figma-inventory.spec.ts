import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { normalizeInventory, parseInventoryJson } from './figma-inventory.js';
import type { FigmaVariableInventory } from './figma-inventory.js';

const fixtureText = readFileSync(new URL('../fixtures/figma-variable-inventory.json', import.meta.url), 'utf8');
const fixture = normalizeInventory(parseInventoryJson(fixtureText));

function rawFromCanonical(inventory: FigmaVariableInventory): Record<string, unknown> {
  return {
    success: true,
    totalCollections: inventory.collections.length,
    totalVariables: inventory.variables.length,
    collections: inventory.collections.map((collection) => ({
      ...collection,
      remote: false,
      hiddenFromPublishing: false,
      variableIds: [],
    })),
    variables: inventory.variables.map((variable) => ({
      id: variable.id,
      name: variable.name,
      key: variable.key,
      variableCollectionId: variable.collectionId,
      resolvedType: variable.type,
      valuesByMode: variable.valuesByMode,
      description: 'dropped bridge metadata',
      remote: false,
      hiddenFromPublishing: false,
      scopes: ['ALL_SCOPES'],
    })),
  };
}

describe('figma inventory normalization', () => {
  it('accepts the committed curated fixture', () => {
    expect(fixture.collections).toHaveLength(6);
    expect(fixture.variables).toHaveLength(111);
    expect(fixture.source.acceptedNodeId).toBe('8:119');
  });

  it('normalizes a raw bridge response and drops transport metadata', () => {
    const normalized = normalizeInventory(rawFromCanonical(fixture), { source: fixture.source });
    expect(normalized).toEqual(fixture);
  });

  it('unwraps an MCP text envelope before normalization', () => {
    const envelope = { content: [{ type: 'text', text: JSON.stringify(rawFromCanonical(fixture)) }] };
    expect(normalizeInventory(envelope, { source: fixture.source })).toEqual(fixture);
  });

  it('rejects truncated or invalid JSON', () => {
    expect(() => parseInventoryJson(fixtureText.slice(0, 100))).toThrow(/not valid JSON/);
  });

  it('rejects raw responses with mismatched totals', () => {
    const raw = rawFromCanonical(fixture);
    raw.totalVariables = 112;
    expect(() => normalizeInventory(raw, { source: fixture.source })).toThrow(/totalVariables/);
  });

  it('rejects duplicate variable ids', () => {
    const mutated = structuredClone(fixture);
    mutated.variables[1].id = mutated.variables[0].id;
    expect(() => normalizeInventory(mutated)).toThrow(/duplicate variable id/);
  });

  it('rejects variables whose mode keys do not match collection modes', () => {
    const mutated = structuredClone(fixture);
    mutated.variables[0].valuesByMode = {};
    expect(() => normalizeInventory(mutated)).toThrow(/mode values do not match collection modes/);
  });

  it('rejects leading-zero numeric path segments', () => {
    const mutated = structuredClone(fixture);
    const spacing = mutated.variables.find((variable) => variable.name === 'space/4');
    if (!spacing) throw new Error('missing space/4 fixture');
    spacing.name = 'space/04';
    expect(() => normalizeInventory(mutated)).toThrow(/leading-zero numeric path segments/);
  });

  it('rejects unsafe mode id characters', () => {
    const mutated = structuredClone(fixture);
    mutated.collections[0].modes[0].modeId = 'bad mode';
    mutated.collections[0].defaultModeId = 'bad mode';
    expect(() => normalizeInventory(mutated)).toThrow(/mode id contains unsafe characters/);
  });

  it('rejects a fully consistent crafted __proto__ mode id', () => {
    const mutated = structuredClone(fixture);
    const collection = mutated.collections[0];
    collection.modes[0].modeId = '__proto__';
    collection.defaultModeId = '__proto__';
    for (const variable of mutated.variables.filter((candidate) => candidate.collectionId === collection.id)) {
      const value = Object.values(variable.valuesByMode)[0];
      variable.valuesByMode = Object.fromEntries([['__proto__', value]]);
    }
    expect(() => normalizeInventory(mutated)).toThrow(/mode id contains unsafe characters/);
  });
});
