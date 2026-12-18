import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { normalizeInventory, parseInventoryJson } from './figma-inventory.js';
import { taxonomyManifest } from './taxonomy-manifest.js';
import { buildCanonicalTokens } from './token-model.js';
import type { CanonicalToken } from './token-model.js';

const inventory = normalizeInventory(
  parseInventoryJson(readFileSync(new URL('../fixtures/figma-variable-inventory.json', import.meta.url), 'utf8')),
);
const canonicalTokens = buildCanonicalTokens(inventory);

function byName(name: string): CanonicalToken {
  const token = canonicalTokens.find((candidate) => candidate.figmaName === name);
  if (!token) throw new Error(`missing test token ${name}`);
  return token;
}

function defaultValue(token: CanonicalToken) {
  return token.valuesByMode[token.defaultModeId];
}

describe('canonical token model', () => {
  it('maps accepted Figma names to stable CSS custom property names', () => {
    expect(byName('navy/950').cssName).toBe('--rt-primitive-color-navy-950');
    expect(byName('text/muted').cssName).toBe('--rt-color-text-muted');
    expect(byName('font/family/sans').cssName).toBe('--rt-font-family-sans');
    expect(byName('font/size/2xl').cssName).toBe('--rt-font-size-2xl');
    expect(byName('font/line-height/xs').cssName).toBe('--rt-font-line-height-xs');
    expect(byName('font/weight/regular').cssName).toBe('--rt-font-weight-regular');
    expect(byName('space/16').cssName).toBe('--rt-space-16');
    expect(byName('radius/md').cssName).toBe('--rt-radius-md');
    expect(byName('border-width/default').cssName).toBe('--rt-border-width-default');
  });

  it('maps accepted Figma names to semantic TypeScript paths', () => {
    expect(byName('text/muted').tsPath).toEqual(['color', 'text', 'muted']);
    expect(byName('action/primary-fill-hover').tsPath).toEqual(['color', 'action', 'primaryFillHover']);
    expect(byName('navy/950').tsPath).toEqual(['primitives', 'color', 'navy', '950']);
    expect(byName('font/family/mono').tsPath).toEqual(['typography', 'fontFamily', 'mono']);
    expect(byName('font/size/2xl').tsPath).toEqual(['typography', 'fontSize', '2xl']);
    expect(byName('font/line-height/xs').tsPath).toEqual(['typography', 'lineHeight', 'xs']);
    expect(byName('font/weight/semibold').tsPath).toEqual(['typography', 'fontWeight', 'semibold']);
    expect(byName('space/16').tsPath).toEqual(['spacing', '16']);
    expect(byName('radius/md').tsPath).toEqual(['radius', 'md']);
    expect(byName('border-width/default').tsPath).toEqual(['borderWidth', 'default']);
  });

  it('resolves color aliases and alpha colors to concrete lowercase hex', () => {
    expect(defaultValue(byName('text/primary'))).toEqual({ kind: 'color', css: '#eef2f7', ts: '#eef2f7' });
    expect(defaultValue(byName('overlay/scrim'))).toEqual({ kind: 'color', css: '#050a12b8', ts: '#050a12b8' });
  });

  it('converts dimensions, font weights, and font families', () => {
    expect(defaultValue(byName('font/size/sm')).ts).toBe('14px');
    expect(defaultValue(byName('font/line-height/sm')).ts).toBe('20px');
    expect(defaultValue(byName('font/weight/semibold')).ts).toBe(600);
    expect(defaultValue(byName('font/family/mono')).ts).toBe('JetBrains Mono');
    expect(defaultValue(byName('space/0')).ts).toBe('0px');
    expect(defaultValue(byName('border-width/default')).ts).toBe('1px');
  });

  it('keeps manifest entries unique and reconciled with the accepted fixture baseline', () => {
    for (const [collectionName, requiredNames] of Object.entries(taxonomyManifest)) {
      expect(new Set(requiredNames).size).toBe(requiredNames.length);
      const collection = inventory.collections.find((candidate) => candidate.name === collectionName);
      if (!collection) throw new Error(`missing manifest collection ${collectionName}`);
      const actualNames = inventory.variables
        .filter((variable) => variable.collectionId === collection.id)
        .map((variable) => variable.name);
      expect(actualNames).toEqual([...requiredNames]);
    }
  });

  it('rejects unexpected collections', () => {
    const mutated = structuredClone(inventory);
    mutated.collections.push({
      ...mutated.collections[0],
      id: 'VariableCollectionId:extra',
      name: 'Unexpected Collection',
    });
    expect(() => buildCanonicalTokens(mutated)).toThrow(/unsupported collection/);
  });

  it('rejects incomplete taxonomy before writing artifacts', () => {
    const mutated = structuredClone(inventory);
    mutated.variables = mutated.variables.filter((variable) => variable.name !== 'font/size/sm');
    expect(() => buildCanonicalTokens(mutated)).toThrow(/incomplete taxonomy.*font\/size\/sm/);
  });

  it('rejects duplicate generated public names', () => {
    const mutated = structuredClone(inventory);
    const base = mutated.variables[0];
    mutated.variables.push(
      { ...base, id: 'VariableID:extra:1', key: 'extra-1', name: 'navy/extra' },
      { ...base, id: 'VariableID:extra:2', key: 'extra-2', name: 'navy/extra' },
    );
    expect(() => buildCanonicalTokens(mutated)).toThrow(/duplicate generated/);
  });

  it('rejects unresolved aliases', () => {
    const mutated = structuredClone(inventory);
    const textPrimary = mutated.variables.find((variable) => variable.name === 'text/primary');
    if (!textPrimary) throw new Error('missing text/primary fixture');
    textPrimary.valuesByMode[textPrimary.collectionId === 'VariableCollectionId:8:3' ? '8:1' : '8:0'] = {
      type: 'VARIABLE_ALIAS',
      id: 'VariableID:missing',
    };
    expect(() => buildCanonicalTokens(mutated)).toThrow(/missing alias/);
  });

  it('rejects alias cycles', () => {
    const mutated = structuredClone(inventory);
    const first = mutated.variables.find((variable) => variable.name === 'text/primary');
    const second = mutated.variables.find((variable) => variable.name === 'text/secondary');
    if (!first || !second) throw new Error('missing semantic fixture aliases');
    first.valuesByMode['8:1'] = { type: 'VARIABLE_ALIAS', id: second.id };
    second.valuesByMode['8:1'] = { type: 'VARIABLE_ALIAS', id: first.id };
    expect(() => buildCanonicalTokens(mutated)).toThrow(/alias cycle/);
  });

  it('rejects alias type mismatches', () => {
    const mutated = structuredClone(inventory);
    const target = mutated.variables.find((variable) => variable.name === 'navy/50');
    if (!target) throw new Error('missing navy/50 fixture');
    target.type = 'FLOAT';
    expect(() => buildCanonicalTokens(mutated)).toThrow(/mismatched type/);
  });
});
