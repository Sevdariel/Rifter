export interface FigmaInventorySource {
  figmaFile: string;
  fileKey: string;
  acceptedNodeId: string;
  bridgeVersion: string;
}

export interface FigmaVariableMode {
  modeId: string;
  name: string;
}

export interface FigmaVariableCollection {
  id: string;
  name: string;
  key: string;
  defaultModeId: string;
  modes: FigmaVariableMode[];
}

export interface FigmaColorValue {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface FigmaAliasValue {
  type: 'VARIABLE_ALIAS';
  id: string;
}

export type FigmaVariableType = 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
export type FigmaConcreteValue = FigmaColorValue | string | number | boolean;
export type FigmaVariableValue = FigmaConcreteValue | FigmaAliasValue;

export interface FigmaVariable {
  id: string;
  name: string;
  key: string;
  collectionId: string;
  type: FigmaVariableType;
  valuesByMode: Record<string, FigmaVariableValue>;
}

export interface FigmaVariableInventory {
  source: FigmaInventorySource;
  collections: FigmaVariableCollection[];
  variables: FigmaVariable[];
}

export interface NormalizeInventoryOptions {
  source?: FigmaInventorySource;
  acceptedNodeId?: string;
}

const variableTypes = new Set<FigmaVariableType>(['COLOR', 'FLOAT', 'STRING', 'BOOLEAN']);
const inventoryKeys = ['collections', 'source', 'variables'];
const collectionKeys = ['defaultModeId', 'id', 'key', 'modes', 'name'];
const variableKeys = ['collectionId', 'id', 'key', 'name', 'type', 'valuesByMode'];
const sourceKeys = ['acceptedNodeId', 'bridgeVersion', 'figmaFile', 'fileKey'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: string[]): boolean {
  const keys = Object.keys(value).sort();
  return keys.length === expected.length && expected.every((key) => keys.includes(key));
}

function fail(message: string): never {
  throw new Error(`invalid Figma variable inventory: ${message}`);
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) fail(`${label} must be a nonempty string`);
  if (/[\u0000-\u001f\u007f]/.test(value)) fail(`${label} contains a control character`);
  return value;
}

function requireFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${label} must be a finite number`);
  return value;
}

function parseJson(text: string, label: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`invalid Figma variable inventory: ${label} is not valid JSON (${detail})`);
  }
}

export function parseInventoryJson(text: string): unknown {
  return parseJson(text, 'input');
}

function unwrapMcpEnvelope(payload: unknown): unknown {
  if (!isRecord(payload) || !Array.isArray(payload.content)) return payload;
  const textPart = payload.content.find(
    (part): part is { type: string; text: string } =>
      isRecord(part) && part.type === 'text' && typeof part.text === 'string',
  );
  if (!textPart) fail('MCP envelope has no text JSON part');
  return parseJson(textPart.text, 'MCP response');
}

function isCanonicalInventory(payload: unknown): payload is FigmaVariableInventory {
  return isRecord(payload) && hasExactKeys(payload, inventoryKeys) && isRecord(payload.source);
}

function normalizeRawInventory(payload: unknown, source: FigmaInventorySource): FigmaVariableInventory {
  if (!isRecord(payload) || payload.success !== true) fail('raw bridge response must have success=true');
  if (!Array.isArray(payload.collections) || !Array.isArray(payload.variables)) {
    fail('raw bridge response must contain collections and variables arrays');
  }
  if (payload.totalCollections !== payload.collections.length)
    fail('raw collection count does not match totalCollections');
  if (payload.totalVariables !== payload.variables.length) fail('raw variable count does not match totalVariables');

  const collections = payload.collections.map((collection, index) => {
    if (!isRecord(collection)) fail(`raw collection ${index} must be an object`);
    return {
      id: collection.id,
      name: collection.name,
      key: collection.key,
      defaultModeId: collection.defaultModeId,
      modes: collection.modes,
    };
  });
  const variables = payload.variables.map((variable, index) => {
    if (!isRecord(variable)) fail(`raw variable ${index} must be an object`);
    return {
      id: variable.id,
      name: variable.name,
      key: variable.key,
      collectionId: variable.variableCollectionId,
      type: variable.resolvedType,
      valuesByMode: variable.valuesByMode,
    };
  });
  return validateInventory({ source, collections, variables });
}

export function normalizeInventory(payload: unknown, options: NormalizeInventoryOptions = {}): FigmaVariableInventory {
  const unwrapped = unwrapMcpEnvelope(payload);
  if (isCanonicalInventory(unwrapped)) {
    const inventory = validateInventory(unwrapped);
    if (!options.acceptedNodeId) return inventory;
    return validateInventory({
      ...inventory,
      source: { ...inventory.source, acceptedNodeId: options.acceptedNodeId },
    });
  }
  if (!options.source) fail('raw bridge input requires source metadata from the existing fixture');
  const source = options.acceptedNodeId
    ? { ...options.source, acceptedNodeId: options.acceptedNodeId }
    : options.source;
  return normalizeRawInventory(unwrapped, source);
}

function validateSource(source: unknown): FigmaInventorySource {
  if (!isRecord(source) || !hasExactKeys(source, sourceKeys))
    fail('source must contain exactly the curated metadata keys');
  const valid = {
    figmaFile: requireString(source.figmaFile, 'source.figmaFile'),
    fileKey: requireString(source.fileKey, 'source.fileKey'),
    acceptedNodeId: requireString(source.acceptedNodeId, 'source.acceptedNodeId'),
    bridgeVersion: requireString(source.bridgeVersion, 'source.bridgeVersion'),
  };
  if (!/^\d+:\d+$/.test(valid.acceptedNodeId)) fail('source.acceptedNodeId must be a Figma node id');
  return valid;
}

function validateValue(value: unknown, variableType: FigmaVariableType, label: string): FigmaVariableValue {
  if (isRecord(value) && value.type === 'VARIABLE_ALIAS') {
    if (!hasExactKeys(value, ['id', 'type'])) fail(`${label} alias must contain only type and id`);
    return { type: 'VARIABLE_ALIAS', id: requireString(value.id, `${label} alias id`) };
  }
  if (variableType === 'COLOR') {
    if (!isRecord(value) || !hasExactKeys(value, ['a', 'b', 'g', 'r']))
      fail(`${label} must be an RGBA object or alias`);
    const color = {
      r: requireFiniteNumber(value.r, `${label}.r`),
      g: requireFiniteNumber(value.g, `${label}.g`),
      b: requireFiniteNumber(value.b, `${label}.b`),
      a: requireFiniteNumber(value.a, `${label}.a`),
    };
    for (const [channel, channelValue] of Object.entries(color)) {
      if (channelValue < 0 || channelValue > 1) fail(`${label}.${channel} outside 0..1`);
    }
    return color;
  }
  if (variableType === 'FLOAT') {
    if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${label} must be a finite number or alias`);
    return value;
  }
  if (variableType === 'STRING') return requireString(value, label);
  if (variableType === 'BOOLEAN') {
    if (typeof value !== 'boolean') fail(`${label} must be a boolean or alias`);
    return value;
  }
  fail(`${label} has unsupported variable type`);
}

export function validateInventory(payload: unknown): FigmaVariableInventory {
  if (!isRecord(payload) || !hasExactKeys(payload, inventoryKeys)) {
    fail('root must contain exactly source, collections, variables');
  }
  const source = validateSource(payload.source);
  if (!Array.isArray(payload.collections) || payload.collections.length === 0)
    fail('collections must be a nonempty array');
  if (!Array.isArray(payload.variables) || payload.variables.length === 0) fail('variables must be a nonempty array');

  const collectionIds = new Set<string>();
  const collectionKeysSeen = new Set<string>();
  const collections = payload.collections.map((input, index) => {
    if (!isRecord(input) || !hasExactKeys(input, collectionKeys)) fail(`collection ${index} must use curated keys`);
    const collection: FigmaVariableCollection = {
      id: requireString(input.id, `collection ${index} id`),
      name: requireString(input.name, `collection ${index} name`),
      key: requireString(input.key, `collection ${index} key`),
      defaultModeId: requireString(input.defaultModeId, `collection ${index} defaultModeId`),
      modes: [],
    };
    if (collectionIds.has(collection.id)) fail(`duplicate collection id ${collection.id}`);
    if (collectionKeysSeen.has(collection.key)) fail(`duplicate collection key ${collection.key}`);
    collectionIds.add(collection.id);
    collectionKeysSeen.add(collection.key);
    if (!Array.isArray(input.modes) || input.modes.length === 0) fail(`${collection.name} modes must be nonempty`);
    const modeIds = new Set<string>();
    collection.modes = input.modes.map((mode, modeIndex) => {
      if (!isRecord(mode) || !hasExactKeys(mode, ['modeId', 'name']))
        fail(`${collection.name} mode ${modeIndex} invalid`);
      const validMode = {
        modeId: requireString(mode.modeId, `${collection.name} mode id`),
        name: requireString(mode.name, `${collection.name} mode name`),
      };
      if (!/^[A-Za-z0-9:_-]+$/.test(validMode.modeId) || validMode.modeId === '__proto__') {
        fail(`${collection.name} mode id contains unsafe characters`);
      }
      if (modeIds.has(validMode.modeId)) fail(`${collection.name} duplicate mode ${validMode.modeId}`);
      modeIds.add(validMode.modeId);
      return validMode;
    });
    if (!modeIds.has(collection.defaultModeId)) fail(`${collection.name} defaultModeId is not one of its modes`);
    return collection;
  });

  const variableIds = new Set<string>();
  const variableKeysSeen = new Set<string>();
  const variables = payload.variables.map((input, index) => {
    if (!isRecord(input) || !hasExactKeys(input, variableKeys)) fail(`variable ${index} must use curated keys`);
    const type = requireString(input.type, `variable ${index} type`) as FigmaVariableType;
    if (!variableTypes.has(type)) fail(`variable ${index} unsupported type ${type}`);
    const variable: FigmaVariable = {
      id: requireString(input.id, `variable ${index} id`),
      name: requireString(input.name, `variable ${index} name`),
      key: requireString(input.key, `variable ${index} key`),
      collectionId: requireString(input.collectionId, `variable ${index} collectionId`),
      type,
      valuesByMode: Object.create(null) as Record<string, FigmaVariableValue>,
    };
    const nameSegments = variable.name.split('/');
    if (!nameSegments.every((segment) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(segment))) {
      fail(`${variable.name} must use lowercase kebab-case path segments`);
    }
    if (nameSegments.some((segment) => /^0\d+$/.test(segment))) {
      fail(`${variable.name} must not use leading-zero numeric path segments`);
    }
    if (variableIds.has(variable.id)) fail(`duplicate variable id ${variable.id}`);
    if (variableKeysSeen.has(variable.key)) fail(`duplicate variable key ${variable.key}`);
    variableIds.add(variable.id);
    variableKeysSeen.add(variable.key);
    const collection = collections.find((candidate) => candidate.id === variable.collectionId);
    if (!collection) fail(`${variable.name} references unknown collection ${variable.collectionId}`);
    if (!isRecord(input.valuesByMode)) fail(`${variable.name} valuesByMode must be an object`);
    const expectedModeIds = collection.modes.map((mode) => mode.modeId).sort();
    const actualModeIds = Object.keys(input.valuesByMode).sort();
    if (expectedModeIds.join('\0') !== actualModeIds.join('\0')) {
      fail(`${variable.name} mode values do not match collection modes`);
    }
    for (const [modeId, value] of Object.entries(input.valuesByMode)) {
      variable.valuesByMode[modeId] = validateValue(value, type, `${variable.name} mode ${modeId}`);
    }
    return variable;
  });
  return { source, collections, variables };
}
