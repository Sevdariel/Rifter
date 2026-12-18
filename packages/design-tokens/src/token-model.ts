import type { FigmaConcreteValue, FigmaVariable, FigmaVariableInventory } from './figma-inventory.js';
import { taxonomyManifest } from './taxonomy-manifest.js';

export type CssColorValue = `#${string}`;
export type CssLengthValue = `${number}px`;

export type ResolvedTokenValue =
  | { kind: 'color'; css: CssColorValue; ts: CssColorValue }
  | { kind: 'length'; css: CssLengthValue; ts: CssLengthValue }
  | { kind: 'fontWeight'; css: number; ts: number }
  | { kind: 'fontFamily'; css: string; ts: string };

export type CollectionKind = 'colorPrimitive' | 'colorSemantic' | 'typography' | 'spacing' | 'radii' | 'borders';

export interface CanonicalToken {
  variableId: string;
  variableKey: string;
  figmaName: string;
  collectionKind: CollectionKind;
  cssName: `--rt-${string}`;
  tsPath: string[];
  valuesByMode: Record<string, ResolvedTokenValue>;
  defaultModeId: string;
}

const collectionKinds = new Map<string, CollectionKind>([
  ['Rifter Color Primitives', 'colorPrimitive'],
  ['Rifter Color Semantic', 'colorSemantic'],
  ['Rifter Typography', 'typography'],
  ['Rifter Spacing', 'spacing'],
  ['Rifter Radii', 'radii'],
  ['Rifter Borders', 'borders'],
]);

function fail(message: string): never {
  throw new Error(`invalid design token model: ${message}`);
}

function isAlias(value: unknown): value is { type: 'VARIABLE_ALIAS'; id: string } {
  return typeof value === 'object' && value !== null && (value as { type?: unknown }).type === 'VARIABLE_ALIAS';
}

function camelSegment(segment: string): string {
  return segment.replace(/-([a-z0-9])/g, (_, character: string) => character.toUpperCase());
}

function hexChannel(value: number, label: string): string {
  const byte = Math.round(value * 255);
  if (byte < 0 || byte > 255) fail(`${label} does not fit in one byte`);
  return byte.toString(16).padStart(2, '0');
}

function quoteCssString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function requireWholeNumber(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 0) fail(`${label} must be a nonnegative whole number`);
  return value;
}

function requireEvenDimension(value: number, label: string): void {
  if (value % 2 !== 0) fail(`${label} must use an even-pixel value`);
}

function tokenValue(variable: FigmaVariable, kind: CollectionKind, value: FigmaConcreteValue): ResolvedTokenValue {
  const label = `${variable.name} (${kind})`;
  if (kind === 'colorPrimitive' || kind === 'colorSemantic') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(`${label} must resolve to a color`);
    const hex = `#${hexChannel(value.r, `${label}.r`)}${hexChannel(value.g, `${label}.g`)}${hexChannel(value.b, `${label}.b`)}`;
    const alpha = hexChannel(value.a, `${label}.a`);
    const color = (alpha === 'ff' ? hex : `${hex}${alpha}`) as CssColorValue;
    return { kind: 'color', css: color, ts: color };
  }
  if (kind === 'typography' && variable.name.startsWith('font/family/')) {
    if (typeof value !== 'string') fail(`${label} must resolve to a font family string`);
    if (!/^[\p{L}\p{N} _-]+$/u.test(value)) fail(`${label} contains unsupported font family characters`);
    return { kind: 'fontFamily', css: quoteCssString(value), ts: value };
  }
  if (kind === 'typography' && variable.name.startsWith('font/weight/')) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0)
      fail(`${label} must be a positive integer weight`);
    return { kind: 'fontWeight', css: value, ts: value };
  }
  if (typeof value !== 'number') fail(`${label} must resolve to a number`);
  const amount = requireWholeNumber(value, label);
  if (kind === 'borders') {
    if (amount !== 0 && amount !== 1 && amount % 2 !== 0)
      fail(`${label} must be even except the accepted 1px hairline`);
  } else {
    requireEvenDimension(amount, label);
  }
  const length = `${amount}px` as CssLengthValue;
  return { kind: 'length', css: length, ts: length };
}

function resolveConcreteValue(
  variable: FigmaVariable,
  modeId: string,
  variablesById: Map<string, FigmaVariable>,
  chain: string[],
): FigmaConcreteValue {
  if (chain.includes(variable.id)) fail(`alias cycle ${[...chain, variable.id].join(' -> ')}`);
  const directValue = variable.valuesByMode[modeId];
  const value =
    directValue !== undefined
      ? directValue
      : Object.keys(variable.valuesByMode).length === 1
        ? Object.values(variable.valuesByMode)[0]
        : undefined;
  if (value === undefined) fail(`${variable.name} has no unambiguous value for mode ${modeId}`);
  if (!isAlias(value)) return value;
  const target = variablesById.get(value.id);
  if (!target) fail(`${variable.name} references missing alias ${value.id}`);
  if (target.type !== variable.type) fail(`${variable.name} aliases ${target.name} with mismatched type`);
  return resolveConcreteValue(target, modeId, variablesById, [...chain, variable.id]);
}

function publicNames(variable: FigmaVariable, kind: CollectionKind): { cssName: `--rt-${string}`; tsPath: string[] } {
  const segments = variable.name.split('/');
  if (kind === 'colorPrimitive') {
    return {
      cssName: `--rt-primitive-color-${segments.join('-')}`,
      tsPath: ['primitives', 'color', ...segments.map(camelSegment)],
    };
  }
  if (kind === 'colorSemantic') {
    return {
      cssName: `--rt-color-${segments.join('-')}`,
      tsPath: ['color', ...segments.map(camelSegment)],
    };
  }
  if (kind === 'typography') {
    const [font, group, ...name] = segments;
    if (font !== 'font' || !group || name.length !== 1) fail(`${variable.name} must use font/<group>/<name>`);
    const groups = new Map([
      ['family', 'fontFamily'],
      ['size', 'fontSize'],
      ['line-height', 'lineHeight'],
      ['weight', 'fontWeight'],
    ]);
    const tsGroup = groups.get(group);
    if (!tsGroup) fail(`${variable.name} uses unsupported typography group ${group}`);
    return { cssName: `--rt-font-${group}-${name[0]}`, tsPath: ['typography', tsGroup, camelSegment(name[0])] };
  }
  const prefixes = {
    spacing: ['space', '--rt-space', 'spacing'],
    radii: ['radius', '--rt-radius', 'radius'],
    borders: ['border-width', '--rt-border-width', 'borderWidth'],
  } as const;
  const [prefix, cssPrefix, tsRoot] = prefixes[kind];
  if (segments[0] !== prefix || segments.length !== 2) fail(`${variable.name} must use ${prefix}/<name>`);
  return { cssName: `${cssPrefix}-${segments[1]}`, tsPath: [tsRoot, camelSegment(segments[1])] };
}

function validateTaxonomyCompleteness(inventory: FigmaVariableInventory): void {
  const supportedCollections = new Set(Object.keys(taxonomyManifest));
  const unknownCollections = inventory.collections.filter((collection) => !supportedCollections.has(collection.name));
  if (unknownCollections.length > 0) {
    fail(`unsupported collection ${unknownCollections[0].name}`);
  }
  for (const [collectionName, requiredNames] of Object.entries(taxonomyManifest)) {
    const matchingCollections = inventory.collections.filter((collection) => collection.name === collectionName);
    if (matchingCollections.length !== 1) {
      fail(`taxonomy manifest requires exactly one ${collectionName} collection, found ${matchingCollections.length}`);
    }
    const variableNames = new Set(
      inventory.variables
        .filter((variable) => variable.collectionId === matchingCollections[0].id)
        .map((variable) => variable.name),
    );
    const missing = requiredNames.filter((name) => !variableNames.has(name));
    if (missing.length > 0) {
      fail(
        `incomplete taxonomy in ${collectionName}; missing ${missing.length} required variable(s): ${missing.slice(0, 5).join(', ')}`,
      );
    }
  }
}

export function buildCanonicalTokens(inventory: FigmaVariableInventory): CanonicalToken[] {
  validateTaxonomyCompleteness(inventory);
  const collectionById = new Map(inventory.collections.map((collection) => [collection.id, collection]));
  const variablesById = new Map(inventory.variables.map((variable) => [variable.id, variable]));
  const cssNames = new Set<string>();
  const tsPaths = new Set<string>();

  return inventory.variables.map((variable) => {
    const collection = collectionById.get(variable.collectionId);
    if (!collection) fail(`${variable.name} references unknown collection`);
    const kind = collectionKinds.get(collection.name);
    if (!kind) fail(`unsupported collection ${collection.name}`);
    const { cssName, tsPath } = publicNames(variable, kind);
    if (cssNames.has(cssName)) fail(`duplicate generated CSS token ${cssName}`);
    cssNames.add(cssName);
    const tsKey = tsPath.join('\0');
    if (tsPaths.has(tsKey)) fail(`duplicate generated TypeScript token ${tsPath.join('.')}`);
    tsPaths.add(tsKey);

    const valuesByMode = Object.create(null) as Record<string, ResolvedTokenValue>;
    for (const modeId of Object.keys(variable.valuesByMode)) {
      const concrete = resolveConcreteValue(variable, modeId, variablesById, []);
      valuesByMode[modeId] = tokenValue(variable, kind, concrete);
    }
    return {
      variableId: variable.id,
      variableKey: variable.key,
      figmaName: variable.name,
      collectionKind: kind,
      cssName,
      tsPath,
      valuesByMode,
      defaultModeId: collection.defaultModeId,
    };
  });
}
