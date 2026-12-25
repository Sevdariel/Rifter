#!/usr/bin/env node
/**
 * Model evaluation harness: committed Match-V5 fixtures -> analyzeMatch for
 * each candidate local Ollama model -> deterministic technical quality scores.
 *
 * This is an operator tool, never a test dependency: it calls the local
 * Ollama instance only when run explicitly.
 *
 * Usage:
 *   pnpm -C packages/analysis build
 *   node packages/analysis/scripts/eval-models.mjs \
 *     --models qwen3.5:9b,qwen3.5:4b \
 *     --out eval-results.json [--locale pl|en] [--max-fixtures 3]
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import {
  analyzeMatch,
  buildModelEvalResult,
  detectMoments,
  emptyEvalUsage,
  matchV5ToNormalized,
  ollamaGenerateJson,
  ollamaModelDigest,
  PROMPT_VERSION,
  rankModelEvalResults,
  REPORT_CONTRACT_VERSION,
} from '../dist/index.js';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const FLAGS = new Set(['--models', '--out', '--locale', '--base-url', '--fixtures-dir', '--max-fixtures']);
function argValue(flag, fallback) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : fallback;
}
const unknown = args.filter((arg, index) => arg.startsWith('--') && !FLAGS.has(arg));
if (unknown.length) {
  console.error(`unknown flag(s): ${unknown.join(', ')}`);
  process.exit(1);
}

const models = argValue('--models', '')
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);
if (!models.length) {
  console.error(
    'usage: eval-models.mjs --models <model[,model]> --out <file> [--locale pl|en] [--base-url url] [--fixtures-dir dir] [--max-fixtures n]',
  );
  process.exit(1);
}
const outPath = argValue('--out', null);
if (!outPath) {
  console.error('missing required --out <file>');
  process.exit(1);
}
const locale = argValue('--locale', 'pl');
if (!['pl', 'en'].includes(locale)) {
  console.error('--locale must be pl or en');
  process.exit(1);
}
const baseUrl = argValue('--base-url', 'http://localhost:11434');
const fixturesDir = resolve(argValue('--fixtures-dir', resolve(PKG, 'fixtures', 'matches')));
const maxFixtures = Number.parseInt(argValue('--max-fixtures', '0'), 10);
const template = readFileSync(resolve(PKG, 'prompts', `v${PROMPT_VERSION}.md`), 'utf8');

let fixtureFiles = readdirSync(fixturesDir)
  .filter((file) => file.endsWith('.json'))
  .sort();
if (Number.isFinite(maxFixtures) && maxFixtures > 0) {
  fixtureFiles = fixtureFiles.slice(0, maxFixtures);
}
if (!fixtureFiles.length) {
  console.error(`no fixture JSON files found in ${fixturesDir}`);
  process.exit(1);
}

const fixtures = fixtureFiles.map((file) => {
  const raw = JSON.parse(readFileSync(resolve(fixturesDir, file), 'utf8'));
  return {
    file,
    match: matchV5ToNormalized({ match: raw.match, timeline: raw.timeline }, 'puuid-target'),
  };
});

const results = [];
for (const model of models) {
  const clientConfig = { baseUrl, model };
  const digest = (await ollamaModelDigest(clientConfig)) ?? 'unknown';
  console.error(`evaluating ${model} digest ${digest} over ${fixtures.length} fixture(s)`);
  const runs = [];
  for (const fixture of fixtures) {
    const { candidates } = detectMoments(fixture.match);
    const started = Date.now();
    try {
      const generate = (req) => ollamaGenerateJson(clientConfig, req);
      const result = await analyzeMatch({ match: fixture.match, locale }, { template, generate, modelDigest: digest });
      runs.push({
        matchId: fixture.match.matchId,
        candidates,
        report: result.report,
        retries: result.retries,
        llmMs: result.timings.llmMs,
        usage: result.usage,
      });
      console.error(`  ${fixture.match.matchId}: ok score input captured in ${Date.now() - started} ms wall`);
    } catch (error) {
      runs.push({
        matchId: fixture.match.matchId,
        candidates,
        retries: 0,
        llmMs: Date.now() - started,
        usage: emptyEvalUsage(),
        error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      });
      console.error(`  ${fixture.match.matchId}: failed — ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  results.push(buildModelEvalResult(model, digest, runs));
}

const ranked = rankModelEvalResults(results);
const report = {
  generatedAt: new Date().toISOString(),
  contractVersion: REPORT_CONTRACT_VERSION,
  promptVersion: PROMPT_VERSION,
  locale,
  fixtureCount: fixtures.length,
  fixtures: fixtures.map((fixture) => ({ file: fixture.file, matchId: fixture.match.matchId })),
  scoring: {
    scale: '0-100 deterministic technical quality',
    weights: { schema: 40, anchoring: 25, coverage: 15, completeness: 20 },
    note: 'Technical compliance proxy, not a human coaching-quality judgment.',
  },
  models: ranked,
};
mkdirSync(dirname(resolve(outPath)), { recursive: true });
writeFileSync(resolve(outPath), `${JSON.stringify(report, null, 2)}\n`);
console.error(
  `wrote ${resolve(outPath)}; ranking: ${ranked.map((r) => `${r.model}=${r.aggregate.meanQualityScore}`).join(', ')}`,
);
