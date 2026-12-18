import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { normalizeInventory, parseInventoryJson } from './figma-inventory.js';
import type { FigmaVariableInventory } from './figma-inventory.js';
import { generateTokens } from './generate-tokens.js';

const repositoryFixturePath = fileURLToPath(new URL('../fixtures/figma-variable-inventory.json', import.meta.url));

async function makePackageRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'rifter-design-tokens-'));
  await mkdir(join(root, 'fixtures'), { recursive: true });
  await mkdir(join(root, 'src'), { recursive: true });
  await copyFile(repositoryFixturePath, join(root, 'fixtures/figma-variable-inventory.json'));
  return root;
}

function rawFromCanonical(inventory: FigmaVariableInventory): Record<string, unknown> {
  return {
    success: true,
    totalCollections: inventory.collections.length,
    totalVariables: inventory.variables.length,
    collections: inventory.collections,
    variables: inventory.variables.map((variable) => ({
      id: variable.id,
      name: variable.name,
      key: variable.key,
      variableCollectionId: variable.collectionId,
      resolvedType: variable.type,
      valuesByMode: variable.valuesByMode,
      remote: false,
      hiddenFromPublishing: false,
      scopes: ['ALL_SCOPES'],
    })),
  };
}

describe('generateTokens', () => {
  it('writes committed artifact shapes in an isolated package tree', async () => {
    const root = await makePackageRoot();
    const result = await generateTokens({ packageRoot: root });
    expect(result.written).toHaveLength(2);
    const css = await readFile(join(root, 'tokens.css'), 'utf8');
    const ts = await readFile(join(root, 'src/tokens.ts'), 'utf8');
    expect(css).toContain('--rt-color-text-primary: #eef2f7;');
    expect(css).toContain('--rt-color-overlay-scrim: #050a12b8;');
    expect(ts).toContain("primary: '#eef2f7'");
    expect(ts).toContain("mono: 'JetBrains Mono'");
  });

  it('passes check mode on a clean tree without writing', async () => {
    const root = await makePackageRoot();
    await generateTokens({ packageRoot: root });
    const before = await readFile(join(root, 'tokens.css'), 'utf8');
    const result = await generateTokens({ packageRoot: root, check: true });
    expect(result.mismatches).toEqual([]);
    expect(result.written).toEqual([]);
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toBe(before);
  });

  it('reports drift in check mode without modifying the artifact', async () => {
    const root = await makePackageRoot();
    await generateTokens({ packageRoot: root });
    const drifted = `${await readFile(join(root, 'tokens.css'), 'utf8')}/* drift */\n`;
    await writeFile(join(root, 'tokens.css'), drifted);
    const result = await generateTokens({ packageRoot: root, check: true });
    expect(result.mismatches).toEqual([resolve(root, 'tokens.css')]);
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toBe(drifted);
  });

  it('normalizes raw bridge input and rewrites the canonical fixture when requested', async () => {
    const root = await makePackageRoot();
    const canonical = normalizeInventory(parseInventoryJson(await readFile(repositoryFixturePath, 'utf8')));
    const rawPath = join(root, 'raw-bridge.json');
    await writeFile(rawPath, JSON.stringify(rawFromCanonical(canonical)));
    const result = await generateTokens({ packageRoot: root, inputPath: rawPath, writeFixture: true });
    expect(result.written).toHaveLength(3);
    const rewritten = normalizeInventory(
      parseInventoryJson(await readFile(join(root, 'fixtures/figma-variable-inventory.json'), 'utf8')),
    );
    expect(rewritten).toEqual(canonical);
  });

  it('rejects type-filtered incomplete bridge input without writing artifacts', async () => {
    const root = await makePackageRoot();
    const canonical = normalizeInventory(parseInventoryJson(await readFile(repositoryFixturePath, 'utf8')));
    const raw = rawFromCanonical(canonical);
    const variables = raw.variables as Array<{ resolvedType?: string }>;
    raw.variables = variables.filter((variable) => variable.resolvedType === 'COLOR');
    raw.totalVariables = (raw.variables as unknown[]).length;
    const rawPath = join(root, 'color-only-bridge.json');
    await writeFile(rawPath, JSON.stringify(raw));
    const fixtureBefore = await readFile(join(root, 'fixtures/figma-variable-inventory.json'), 'utf8');

    await expect(generateTokens({ packageRoot: root, inputPath: rawPath, writeFixture: true })).rejects.toThrow(
      /incomplete taxonomy/,
    );
    expect(await readFile(join(root, 'fixtures/figma-variable-inventory.json'), 'utf8')).toBe(fixtureBefore);
    await expect(readFile(join(root, 'tokens.css'), 'utf8')).rejects.toThrow();
  });

  it('rejects crafted __proto__ mode input without writing artifacts', async () => {
    const root = await makePackageRoot();
    const mutated = structuredClone(
      normalizeInventory(parseInventoryJson(await readFile(repositoryFixturePath, 'utf8'))),
    );
    const collection = mutated.collections[0];
    collection.modes[0].modeId = '__proto__';
    collection.defaultModeId = '__proto__';
    for (const variable of mutated.variables.filter((candidate) => candidate.collectionId === collection.id)) {
      const value = Object.values(variable.valuesByMode)[0];
      variable.valuesByMode = Object.fromEntries([['__proto__', value]]);
    }
    const inputPath = join(root, 'proto-mode.json');
    await writeFile(inputPath, JSON.stringify(mutated));
    const fixtureBefore = await readFile(join(root, 'fixtures/figma-variable-inventory.json'), 'utf8');

    await expect(generateTokens({ packageRoot: root, inputPath, writeFixture: true })).rejects.toThrow(
      /mode id contains unsafe characters/,
    );
    expect(await readFile(join(root, 'fixtures/figma-variable-inventory.json'), 'utf8')).toBe(fixtureBefore);
    await expect(readFile(join(root, 'tokens.css'), 'utf8')).rejects.toThrow();
  });

  it('rejects non-check custom input unless fixture writing is requested', async () => {
    const root = await makePackageRoot();
    await expect(generateTokens({ packageRoot: root, inputPath: join(root, 'other.json') })).rejects.toThrow(
      /--input requires --write-fixture/,
    );
  });

  it('leaves generated outputs untouched when input validation fails', async () => {
    const root = await makePackageRoot();
    await generateTokens({ packageRoot: root });
    const before = await readFile(join(root, 'tokens.css'), 'utf8');
    const invalidPath = join(root, 'invalid.json');
    await writeFile(invalidPath, '{"success":false');
    await expect(generateTokens({ packageRoot: root, inputPath: invalidPath, writeFixture: true })).rejects.toThrow(
      /not valid JSON/,
    );
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toBe(before);
  });
});
