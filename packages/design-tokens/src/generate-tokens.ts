import { constants } from 'node:fs';
import { access, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizeInventory, parseInventoryJson } from './figma-inventory.js';
import type { FigmaInventorySource } from './figma-inventory.js';
import { renderTokensCss, renderTokensTs } from './codegen.js';
import { buildCanonicalTokens } from './token-model.js';

const inputSizeLimit = 5 * 1024 * 1024;

export interface GenerateTokensOptions {
  packageRoot?: string;
  inputPath?: string;
  check?: boolean;
  writeFixture?: boolean;
  acceptedNodeId?: string;
}

export interface GenerateTokensResult {
  written: string[];
  checked: string[];
  mismatches: string[];
}

function packageRootFromMeta(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}

function parseArgs(argv: string[]): GenerateTokensOptions {
  const options: GenerateTokensOptions = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--check') options.check = true;
    else if (argument === '--write-fixture') options.writeFixture = true;
    else if (argument === '--input') {
      const value = argv[index + 1];
      if (!value) throw new Error('--input requires a path');
      options.inputPath = value;
      index += 1;
    } else if (argument === '--accepted-node-id') {
      const value = argv[index + 1];
      if (!value) throw new Error('--accepted-node-id requires a value');
      options.acceptedNodeId = value;
      index += 1;
    } else {
      throw new Error(`unknown argument ${argument}`);
    }
  }
  return options;
}

async function readLimitedJson(path: string): Promise<unknown> {
  const fileStat = await stat(path);
  if (!fileStat.isFile()) throw new Error(`input is not a file: ${path}`);
  if (fileStat.size > inputSizeLimit) throw new Error(`input exceeds ${inputSizeLimit} bytes: ${path}`);
  return parseInventoryJson(await readFile(path, 'utf8'));
}

async function writeAtomic(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 });
  try {
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function readExistingSource(fixturePath: string): Promise<FigmaInventorySource> {
  try {
    await access(fixturePath, constants.R_OK);
  } catch {
    throw new Error('raw bridge input requires an existing canonical fixture for source metadata');
  }
  const existing = normalizeInventory(parseInventoryJson(await readFile(fixturePath, 'utf8')));
  return existing.source;
}

export async function generateTokens(options: GenerateTokensOptions = {}): Promise<GenerateTokensResult> {
  const packageRoot = options.packageRoot ?? packageRootFromMeta();
  const fixturePath = resolve(packageRoot, 'fixtures/figma-variable-inventory.json');
  const inputPath = resolve(packageRoot, options.inputPath ?? 'fixtures/figma-variable-inventory.json');
  if (options.inputPath && !options.writeFixture && !options.check) {
    throw new Error('--input requires --write-fixture unless combined with --check');
  }

  const payload = await readLimitedJson(inputPath);
  const source = options.inputPath ? await readExistingSource(fixturePath) : undefined;
  const inventory = normalizeInventory(payload, { source, acceptedNodeId: options.acceptedNodeId });
  const canonicalTokens = buildCanonicalTokens(inventory);
  const css = renderTokensCss(canonicalTokens);
  const ts = renderTokensTs(canonicalTokens);
  const outputs = [
    { path: resolve(packageRoot, 'tokens.css'), content: css },
    { path: resolve(packageRoot, 'src/tokens.ts'), content: ts },
  ];
  if (options.writeFixture) {
    outputs.push({ path: fixturePath, content: `${JSON.stringify(inventory, null, 2)}\n` });
  }

  if (options.check) {
    const mismatches: string[] = [];
    for (const output of outputs.filter((candidate) => candidate.path !== fixturePath)) {
      let current = '';
      try {
        current = await readFile(output.path, 'utf8');
      } catch {
        mismatches.push(output.path);
        continue;
      }
      if (current !== output.content) mismatches.push(output.path);
    }
    return { written: [], checked: outputs.map((output) => output.path), mismatches };
  }

  for (const output of outputs) await writeAtomic(output.path, output.content);
  return { written: outputs.map((output) => output.path), checked: [], mismatches: [] };
}

async function main(): Promise<void> {
  try {
    const result = await generateTokens(parseArgs(process.argv.slice(2)));
    if (result.mismatches.length > 0) {
      for (const path of result.mismatches) console.error(`generated artifact out of date: ${path}`);
      process.exitCode = 1;
      return;
    }
    for (const path of result.written) console.log(`generated ${path}`);
    if (result.checked.length > 0) console.log('generated artifacts are up to date');
  } catch (error) {
    console.error(`generate-tokens: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

const entry = process.argv[1] ? resolve(process.argv[1]) : '';
if (entry && entry === fileURLToPath(import.meta.url)) void main();
